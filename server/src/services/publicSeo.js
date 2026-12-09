import { AdminUser, Event, HomeContent, MediaAsset, Page, Service, SiteSettings } from '../models/index.js';

const fixedRoutes = new Map([
  ['/','home'],['/about','about'],['/services','services'],['/events','events'],
  ['/training','training'],['/team','team'],['/contact','contact'],['/get-a-quote','get-a-quote'],['/privacy','privacy']
]);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const absoluteUrl = (siteUrl,path) => new URL(path.replace(/^\//,''),`${siteUrl.replace(/\/$/,'')}/`).toString();
const normalizePath = pathname => pathname==='/'?'/':pathname.replace(/\/+$/,'')||'/';
const decodeSlug = value => { try { return decodeURIComponent(value); } catch { return null; } };
const nonempty = value => typeof value==='string' ? value.trim()!=='' : value!==undefined&&value!==null;

function mergedSeo(defaults={},page={},item={}) {
  const result={};
  for(const field of ['title','description','canonicalUrl','shareImage'])result[field]=[item[field],page[field],defaults[field]].find(nonempty);
  result.noIndex=item.noIndex??page.noIndex??defaults.noIndex??false;
  return result;
}

function localBusinessData(settings,siteUrl) {
  if(!settings?.businessName)return null;
  const data={'@context':'https://schema.org','@type':'LocalBusiness','@id':`${absoluteUrl(siteUrl,'/#business')}`,'name':settings.businessName,'url':absoluteUrl(siteUrl,'/')};
  if(settings.address)data.address=settings.address;
  if(settings.phone1)data.telephone=settings.phone1;
  if(settings.email)data.email=settings.email;
  const areas=(settings.serviceAreas||[]).filter(Boolean);if(areas.length)data.areaServed=areas;
  const socials=Object.values(settings.socialLinks||{}).filter(value=>typeof value==='string'&&/^https?:\/\//i.test(value));if(socials.length)data.sameAs=socials;
  const hours=Object.values(settings.hours||{}).filter(value=>typeof value==='string'&&value.trim());if(hours.length)data.openingHours=hours;
  return data;
}

export function injectSeo(html,{title,description,canonical,image,noIndex=false,structuredData=[]}) {
  const parsedCanonical=new URL(canonical),segments=parsedCanonical.pathname.split('/').filter(Boolean);
  const crumbs=[{name:'Home',item:new URL('/',parsedCanonical.origin).toString()}];
  segments.forEach((segment,index)=>crumbs.push({name:index===segments.length-1?title:decodeSlug(segment)?.replace(/-/g,' ')||segment,item:new URL(`/${segments.slice(0,index+1).join('/')}`,parsedCanonical.origin).toString()}));
  const jsonLd=[
    {'@context':'https://schema.org','@type':'WebPage',name:title,url:canonical},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map((crumb,index)=>({'@type':'ListItem',position:index+1,name:crumb.name,item:crumb.item}))},
    ...structuredData
  ].map(data=>`<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`).join('');
  const tags=[
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta name="twitter:card" content="${image?'summary_large_image':'summary'}">`,
    ...(image?[`<meta property="og:image" content="${escapeHtml(image)}">`]:[]),
    `<meta name="robots" content="${noIndex?'noindex,nofollow':'index,follow'}">`,jsonLd
  ].join('');
  const cleanHtml=html.replace(/<title[^>]*>[\s\S]*?<\/title>/i,'').replace(/<meta\s+(?:name="description"|property="og:[^"]+"|name="twitter:[^"]+"|name="robots")[^>]*>/gi,'').replace(/<link\s+rel="canonical"[^>]*>/gi,'');
  return cleanHtml.replace('</head>',`${tags}</head>`);
}

async function routeData(pathname,settings) {
  let entity=null,content=null,itemSeo={},pageSeo={},known=false;
  if(fixedRoutes.has(pathname)) {
    known=true;
    const page=await Page.findOne({slug:fixedRoutes.get(pathname),status:'Published'}).select('published seo').lean();
    if(page){entity=page;content=page.published;pageSeo=page.seo||{};}
    if(pathname==='/')content=(await HomeContent.findOne({key:'home',status:'Published'}).select('published').lean())?.published||content;
  } else {
    const serviceMatch=pathname.match(/^\/services\/([^/]+)$/),eventMatch=pathname.match(/^\/events\/([^/]+)$/);
    if(serviceMatch){known=true;const slug=decodeSlug(serviceMatch[1]);if(slug)entity=await Service.findOne({slug,status:'Published'}).lean();content=entity?.published;itemSeo=content?.seo||{};pageSeo=(await Page.findOne({slug:'services',status:'Published'}).select('seo').lean())?.seo||{};}
    if(eventMatch){known=true;const slug=decodeSlug(eventMatch[1]);if(slug)entity=await Event.findOne({slug,status:'Published'}).lean();content=entity?.published;itemSeo=content?.seo||{};pageSeo=(await Page.findOne({slug:'events',status:'Published'}).select('seo').lean())?.seo||{};}
  }
  const isAdminApp=pathname==='/admin'||pathname.startsWith('/admin/'),missing=(!known&&!isAdminApp)||(known&&!entity&&!isAdminApp);
  const selected=mergedSeo(settings?.defaultSeo,pageSeo,itemSeo),pageTitle=content?.title||content?.heading;
  const title=selected.title||(pageTitle?`${pageTitle} | ${settings?.businessName||'R.G. Bouncer & Bodyguard'}`:settings?.businessName||'R.G. Bouncer & Bodyguard');
  const description=selected.description||content?.shortDescription||content?.paragraph||content?.description||'';
  let canonical=absoluteUrl(settings?.publicSiteUrl||'https://example.invalid',pathname);
  if(selected.canonicalUrl){try{canonical=new URL(selected.canonicalUrl,absoluteUrl(settings?.publicSiteUrl||'https://example.invalid','/')).toString();}catch{/* Keep the generated canonical URL. */}}
  let image=null;if(selected.shareImage)image=(await MediaAsset.findById(selected.shareImage).select('url').lean())?.url||null;
  const jsonLd=[];
  const business=localBusinessData(settings,settings?.publicSiteUrl||'https://example.invalid');if(business)jsonLd.push(business);
  if(entity instanceof Object && entity?.published?.title && pathname.startsWith('/services/')){
    const service={'@context':'https://schema.org','@type':'Service','name':entity.published.title};
    if(business)service.provider={'@id':business['@id']};
    const serviceDescription=entity.published.description||entity.published.shortDescription;if(serviceDescription)service.description=serviceDescription;
    const areas=(settings?.serviceAreas||[]).filter(Boolean);if(areas.length)service.areaServed=areas;
    jsonLd.push(service);
  }
  if(isAdminApp)selected.noIndex=true;
  return {status:missing?404:200,title,description,canonical,image,noIndex:Boolean(selected.noIndex||missing),structuredData:jsonLd};
}

function xmlEscape(value){return escapeHtml(value);}
export async function sitemapXml(siteUrl) {
  const [settings,pages,services,events]=await Promise.all([
    SiteSettings.findOne({key:'main'}).select('defaultSeo').lean(),
    Page.find({status:'Published'}).select('slug seo').lean(),
    Service.find({status:'Published'}).select('slug published.seo').lean(),
    Event.find({status:'Published'}).select('slug published.seo').lean()
  ]);
  const defaults=settings?.defaultSeo||{},urls=new Set();
  for(const page of pages){const path=page.slug==='home'?'/':`/${page.slug}`;if(!mergedSeo(defaults,{},page.seo||{}).noIndex)urls.add(absoluteUrl(siteUrl,path));}
  const sectionSeo=Object.fromEntries(pages.map(page=>[page.slug,page.seo||{}]));
  for(const item of services)if(!mergedSeo(defaults,sectionSeo.services,item.published?.seo||{}).noIndex)urls.add(absoluteUrl(siteUrl,`/services/${item.slug}`));
  for(const item of events)if(!mergedSeo(defaults,sectionSeo.events,item.published?.seo||{}).noIndex)urls.add(absoluteUrl(siteUrl,`/events/${item.slug}`));
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...urls].map(url=>`<url><loc>${xmlEscape(url)}</loc></url>`).join('')}</urlset>`;
}

export async function servePublicDocument(req,res,{siteUrl,html}) {
  if(req.path.startsWith('/api/'))return res.status(404).json({error:'Not found'});
  const pathname=normalizePath(req.path),settings=await SiteSettings.findOne({key:'main'}).lean();
  const metadata=await routeData(pathname,{...(settings||{}),publicSiteUrl:siteUrl});
  const previewAdmin=req.query.preview==='true'&&req.session?.adminId?await AdminUser.exists({_id:req.session.adminId,active:true}):false;
  let hasAdminDraft=false;
  if(previewAdmin&&metadata.status===404){const serviceMatch=pathname.match(/^\/services\/([^/]+)$/),eventMatch=pathname.match(/^\/events\/([^/]+)$/);const slug=decodeSlug(serviceMatch?.[1]||eventMatch?.[1]||'');if(slug)hasAdminDraft=Boolean(await (serviceMatch?Service:Event).exists({slug,status:{$in:['Draft','Published']},draft:{$ne:null}}));}
  const status=hasAdminDraft?200:metadata.status;
  return res.status(status).type('html').send(injectSeo(html,{...metadata,status}));
}

export async function publicRobots(siteUrl) {
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nSitemap: ${absoluteUrl(siteUrl,'/sitemap.xml')}\n`;
}
