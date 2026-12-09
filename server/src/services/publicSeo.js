import { Event, HomeContent, MediaAsset, Page, Service, SiteSettings } from '../models/index.js';

const fixedRoutes = new Map([
  ['/','home'],['/about','about'],['/services','services'],['/events','events'],
  ['/training','training'],['/team','team'],['/contact','contact'],['/get-a-quote','get-a-quote'],['/privacy','privacy']
]);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const absoluteUrl = (siteUrl,path) => new URL(path.replace(/^\//,''),`${siteUrl.replace(/\/$/,'')}/`).toString();

export function injectSeo(html, { title, description, canonical, image, noIndex = false }) {
  const parsedCanonical = new URL(canonical);
  const segments = parsedCanonical.pathname.split('/').filter(Boolean);
  const crumbs = [{name:'Home',item:new URL('/',parsedCanonical.origin).toString()}];
  segments.forEach((segment,index)=>crumbs.push({name:index===segments.length-1?title:decodeURIComponent(segment).replace(/-/g,' '),item:new URL(`/${segments.slice(0,index+1).join('/')}`,parsedCanonical.origin).toString()}));
  const structuredData = [
    {'@context':'https://schema.org','@type':'WebPage',name:title,url:canonical},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map((crumb,index)=>({'@type':'ListItem',position:index+1,name:crumb.name,item:crumb.item}))}
  ].map(data=>`<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`).join('');
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    ...(image ? [`<meta property="og:image" content="${escapeHtml(image)}">`] : []),
    ...(noIndex ? [`<meta name="robots" content="noindex,nofollow">`] : []),
    structuredData
  ].join('');
  const cleanHtml = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i,'').replace(/<meta\s+(?:name="description"|property="og:[^"]+"|name="twitter:[^"]+"|name="robots")[^>]*>/gi,'').replace(/<link\s+rel="canonical"[^>]*>/gi,'');
  return cleanHtml.replace('</head>',`${tags}</head>`);
}

async function seoForPath(pathname, siteUrl) {
  const [settings] = await Promise.all([SiteSettings.findOne({key:'main'}).lean()]);
  let entity = null; let content = null; let seo = null; let known = false;
  if (fixedRoutes.has(pathname)) {
    known = true;
    const page = await Page.findOne({slug:fixedRoutes.get(pathname),status:'Published'}).lean();
    if (page) { entity = page; content = page.published; seo = page.seo; }
    if (pathname === '/') content = (await HomeContent.findOne({key:'home',status:'Published'}).select('published').lean())?.published || content;
  } else {
    const serviceMatch = pathname.match(/^\/services\/([^/]+)$/);
    const eventMatch = pathname.match(/^\/events\/([^/]+)$/);
    if (serviceMatch) { known = true; entity = await Service.findOne({slug:decodeURIComponent(serviceMatch[1]),status:'Published'}).lean(); content = entity?.published; seo = content?.seo; }
    if (eventMatch) { known = true; entity = await Event.findOne({slug:decodeURIComponent(eventMatch[1]),status:'Published'}).lean(); content = entity?.published; seo = content?.seo; }
  }
  const isAdminApp = pathname === '/admin' || pathname.startsWith('/admin/');
  const unknown = !known && !isAdminApp;
  const defaults = settings?.defaultSeo || {};
  const selected = {...defaults,...(seo||{})};
  let image = null;
  if (selected.shareImage) image = (await MediaAsset.findById(selected.shareImage).select('url').lean())?.url || null;
  const pageTitle = content?.title || content?.heading;
  const title = selected.title || (pageTitle ? `${pageTitle} | ${settings?.businessName || 'R.G. Bouncer & Bodyguard'}` : settings?.businessName || 'R.G. Bouncer & Bodyguard');
  const description = selected.description || content?.shortDescription || content?.paragraph || content?.description || '';
  let canonical = absoluteUrl(siteUrl,pathname);
  if (selected.canonicalUrl) { try { canonical = new URL(selected.canonicalUrl,absoluteUrl(siteUrl,'/')).toString(); } catch { /* Use the generated canonical when an editor value is malformed. */ } }
  const missing = unknown || (!entity && !isAdminApp);
  return {status:missing ? 404 : 200,title,description,canonical,image,noIndex:Boolean(selected.noIndex || missing)};
}

function xmlEscape(value) { return escapeHtml(value); }
export async function sitemapXml(siteUrl) {
  const [pages,services,events] = await Promise.all([
    Page.find({status:'Published','seo.noIndex':{$ne:true}}).select('slug seo').lean(),
    Service.find({status:'Published'}).select('slug published.seo').lean(),
    Event.find({status:'Published'}).select('slug published.seo').lean()
  ]);
  const urls = new Set([absoluteUrl(siteUrl,'/')]);
  for (const page of pages) urls.add(absoluteUrl(siteUrl,page.slug==='home'?'/':`/${page.slug}`));
  for (const item of services) if (!item.published?.seo?.noIndex) urls.add(absoluteUrl(siteUrl,`/services/${item.slug}`));
  for (const item of events) if (!item.published?.seo?.noIndex) urls.add(absoluteUrl(siteUrl,`/events/${item.slug}`));
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...urls].map(url=>`<url><loc>${xmlEscape(url)}</loc></url>`).join('')}</urlset>`;
}

export async function servePublicDocument(req,res,{siteUrl,html}) {
  if (req.path.startsWith('/api/')) return res.status(404).json({error:'Not found'});
  const metadata = await seoForPath(req.path,siteUrl);
  const isAdminPreview = req.query.preview === 'true' && Boolean(req.session?.adminId);
  const status = isAdminPreview && metadata.status===404 ? 200 : metadata.status;
  return res.status(status).type('html').send(injectSeo(html,{...metadata,status}));
}

export async function publicRobots(siteUrl) {
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nSitemap: ${absoluteUrl(siteUrl,'/sitemap.xml')}\n`;
}
