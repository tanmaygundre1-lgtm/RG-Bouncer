import { chromium } from 'playwright';

const baseUrl = process.env.SEO_CHECK_BASE_URL || 'http://localhost:5000';
const serviceResponse = await fetch(new URL('/api/v1/public/services', baseUrl));
if (!serviceResponse.ok) throw new Error(`Could not load published services: HTTP ${serviceResponse.status}`);
const services = await serviceResponse.json();
const service = Array.isArray(services) ? services[0] : null;
if (!service) console.warn('No published service was found; checking the services index instead.');

const routes = [
  { name: 'homepage', path: '/' },
  { name: 'service', path: service ? `/services/${encodeURIComponent(service.slug)}` : '/services' },
  { name: 'events', path: '/events' },
];
const browser = await chromium.launch({ headless: true });
const results = [];

try {
  for (const route of routes) {
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({ javaScriptEnabled });
      const page = await context.newPage();
      await page.goto(new URL(route.path, baseUrl).toString(), { waitUntil: 'domcontentloaded' });
      if (javaScriptEnabled) await page.waitForTimeout(1200);
      const metrics = await page.evaluate(() => ({
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content || '',
        canonical: document.querySelector('link[rel="canonical"]')?.href || '',
        h1Count: document.querySelectorAll('h1').length,
        textLength: (document.body.innerText || '').trim().length,
        seoSnapshotPresent: Boolean(document.querySelector('#seo-snapshot')),
        headingOrderValid: (() => {
          const levels = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(heading => Number(heading.tagName.slice(1)));
          return levels.filter(level => level === 1).length === 1 && levels[0] === 1 && levels.slice(1).every((level, index) => level - levels[index] <= 1);
        })(),
      }));
      const result = { route: route.name, javaScriptEnabled, ...metrics };
      results.push(result);
      console.log(JSON.stringify(result));
      await context.close();
    }
  }
} finally {
  await browser.close();
}

const noJavaScript = results.filter(result => !result.javaScriptEnabled);
console.log(`No-JavaScript visible text: ${noJavaScript.some(result => result.textLength > 0) ? 'present' : 'none'}`);
if (results.some(result => !result.title || result.title.length > 60 || !result.description || result.description.length > 160 || !result.canonical || result.h1Count !== 1 || !result.headingOrderValid || result.textLength === 0 || result.seoSnapshotPresent !== !result.javaScriptEnabled)) {
  process.exitCode = 1;
}
