import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { HomeContent, Page, Service, SiteSettings } from '../src/models/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixedSlugs = ['home', 'about', 'services', 'events', 'training', 'team', 'contact', 'get-a-quote', 'privacy'];
const readPath = (record, path) => path.split('.').reduce((value, part) => value?.[part], record);
const empty = value => typeof value !== 'string' || value.trim() === '';

function limited(value, limit) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const prefix = text.slice(0, limit + 1);
  const boundary = prefix.lastIndexOf(' ');
  return prefix.slice(0, boundary > 0 ? boundary : limit).trim();
}

export function routeTitles(markdown) {
  const titles = new Map();
  for (const row of markdown.split(/\r?\n/)) {
    if (!row.startsWith('| `/')) continue;
    const cells = [];
    let cell = '';
    for (let index = 0; index < row.length; index += 1) {
      if (row[index] === '\\' && row[index + 1] === '|') {
        cell += '|';
        index += 1;
      } else if (row[index] === '|') {
        cells.push(cell.trim());
        cell = '';
      } else {
        cell += row[index];
      }
    }
    cells.push(cell.trim());
    cells.shift();
    cells.pop();
    if (cells.length >= 4) titles.set(cells[0].replace(/^`|`$/g, ''), cells[3]);
  }
  return titles;
}

function pageTitle(path, content, businessName, titles) {
  const mapped = titles.get(path);
  return limited(mapped || `${content?.heading || businessName} | ${businessName}`, 60) || limited(businessName, 60);
}

function pageDescription(content, businessName, isHome = false) {
  const candidate = isHome ? content?.hero?.paragraph : content?.paragraph;
  const safeCandidate = /^\[.*REQUIRED.*\]$/i.test(String(candidate || '').trim()) ? '' : candidate;
  return limited(safeCandidate || `Learn about ${businessName} on this page.`, 160);
}

function serviceTitle(slug, content, businessName, titles) {
  const mapped = titles.get(`/services/${slug}`);
  return limited(mapped || `${content?.title || slug} | ${businessName}`, 60) || limited(businessName, 60);
}

function serviceDescription(content, businessName) {
  return limited(content?.shortDescription || content?.description || `Learn about ${content?.title || 'this service'} from ${businessName}.`, 160);
}

export async function writeSeoField(Model, id, path, value, dryRun = false) {
  if (!value) return false;
  const record = await Model.findById(id).select(path).lean();
  if (!record || !empty(readPath(record, path))) return false;
  if (dryRun) return true;
  const result = await Model.updateOne(
    { _id: id, $or: [{ [path]: { $exists: false } }, { [path]: null }, { [path]: '' }, { [path]: { $regex: '^\\s*$' } }] },
    { $set: { [path]: value } },
  );
  return result.modifiedCount === 1;
}

async function applySeo({ dryRun = false } = {}) {
  const [settings, pages, home, services, markdown] = await Promise.all([
    SiteSettings.findOne({ key: 'main' }).select('businessName').lean(),
    Page.find({ slug: { $in: fixedSlugs }, status: 'Published' }).lean(),
    HomeContent.findOne({ key: 'home', status: 'Published' }).select('published').lean(),
    Service.find().select('slug status draft published').lean(),
    readFile(resolve(root, 'docs/SEO.md'), 'utf8'),
  ]);
  const businessName = settings?.businessName || 'R.G. Bouncer & Bodyguard';
  const titles = routeTitles(markdown);
  const changes = [];

  for (const page of pages) {
    const path = page.slug === 'home' ? '/' : `/${page.slug}`;
    const content = page.slug === 'home' ? home?.published : page.published;
    const title = pageTitle(path, content, businessName, titles);
    const description = pageDescription(content, businessName, page.slug === 'home');
    for (const [field, value] of [['title', title], ['description', description]]) {
      if (await writeSeoField(Page, page._id, `seo.${field}`, value, dryRun)) {
        changes.push({ label: `Page ${path} seo.${field}`, value });
      }
    }
  }

  for (const service of services) {
    for (const version of ['published', 'draft']) {
      const content = service[version];
      if (!content) continue;
      const title = serviceTitle(service.slug, content, businessName, titles);
      const description = serviceDescription(content, businessName);
      for (const [field, value] of [['title', title], ['description', description]]) {
        const path = `${version}.seo.${field}`;
        if (await writeSeoField(Service, service._id, path, value, dryRun)) {
          changes.push({ label: `Service /${service.slug} ${path}`, value });
        }
      }
    }
  }

  for (const change of changes) console.log(`${dryRun ? 'Would set' : 'Set'} ${change.label}: ${change.value}`);
  if (!changes.length) console.log('No empty page or service SEO fields found.');
  console.log(`${dryRun ? 'Dry run: ' : ''}${changes.length} SEO field${changes.length === 1 ? '' : 's'} ${dryRun ? 'would change' : 'changed'}.`);
}

async function main() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);
  try {
    await applySeo({ dryRun: process.argv.includes('--dry-run') });
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
