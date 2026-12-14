import { AdminUser, Event, EventCategory, Faq, HomeContent, LandingPage, MediaAsset, Page, Service, SiteSettings, StaffProfile, TrainingModule } from '../models/index.js';

const fixedRoutes = new Map([
  ['/','home'],['/about','about'],['/services','services'],['/events','events'],
  ['/training','training'],['/team','team'],['/contact','contact'],['/get-a-quote','get-a-quote'],['/privacy','privacy']
]);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const absoluteUrl = (siteUrl,path) => new URL(path.replace(/^\//,''),`${siteUrl.replace(/\/$/,'')}/`).toString();
const normalizePath = pathname => pathname==='/'?'/':pathname.replace(/\/+$/,'')||'/';
const decodeSlug = value => { try { return decodeURIComponent(value); } catch { return null; } };
const nonempty = value => typeof value==='string' ? value.trim()!=='' : value!==undefined&&value!==null;
const cleanText = value => typeof value==='string' ? value.replace(/\s+/g,' ').trim() : '';
function limitText(value,limit) {
  const text=cleanText(value);
  if(text.length<=limit)return text;
  const clipped=text.slice(0,limit+1),boundary=clipped.lastIndexOf(' ');
  return clipped.slice(0,boundary>0?boundary:limit).trim();
}

function mergedSeo(defaults={},page={},item={}) {
  const result={};
  for(const field of ['title','description','canonicalUrl','shareImage'])result[field]=[item[field],page[field],defaults[field]].find(nonempty);
  result.noIndex=item.noIndex??page.noIndex??defaults.noIndex??false;
  return result;
}

function areaCities(settings) {
  return (settings?.serviceAreas||[]).filter(value=>typeof value==='string'&&value.trim()).map(name=>({'@type':'City',name:name.trim()}));
}
function timeValue(value) {
  if(typeof value!=='string')return null;
  const match=value.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if(!match)return null;
  let hour=Number(match[1]),minute=Number(match[2]||0);
  if(hour>23||minute>59)return null;
  if(match[3]){if(hour<1||hour>12)return null;hour=hour%12+(match[3].toLowerCase()==='pm'?12:0);}
  return `${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
}
function openingHours(settings) {
  const weekdays={monday:'Monday',mon:'Monday',tuesday:'Tuesday',tue:'Tuesday',tues:'Tuesday',wednesday:'Wednesday',wed:'Wednesday',thursday:'Thursday',thu:'Thursday',thur:'Thursday',thurs:'Thursday',friday:'Friday',fri:'Friday',saturday:'Saturday',sat:'Saturday',sunday:'Sunday',sun:'Sunday'};
  const output=[];
  for(const [key,value] of Object.entries(settings?.hours||{})){
    const day=weekdays[key.toLowerCase()];
    if(!day||!value)continue;
    const open=typeof value==='object'?value.open:null,close=typeof value==='object'?value.close:null;
    let start=timeValue(open),end=timeValue(close);
    if(typeof value==='string'){
      const interval=value.split(/\s*(?:-|–|—|to)\s*/i);
      if(interval.length===2){start=timeValue(interval[0]);end=timeValue(interval[1]);}
    }
    if(start&&end)output.push({'@type':'OpeningHoursSpecification',dayOfWeek:`https://schema.org/${day}`,opens:start,closes:end});
  }
  return output;
}
function localBusinessData(settings,siteUrl) {
  if(!settings?.businessName)return null;
  const data={'@context':'https://schema.org','@type':'LocalBusiness','@id':`${absoluteUrl(siteUrl,'/#business')}`,'name':settings.businessName,'url':absoluteUrl(siteUrl,'/')};
  const address={
    '@type':'PostalAddress',
    streetAddress:cleanText(settings.streetAddress||settings.address),
    addressLocality:cleanText(settings.addressLocality),
    addressRegion:cleanText(settings.addressRegion),
    postalCode:cleanText(settings.postalCode),
    addressCountry:cleanText(settings.addressCountry).toUpperCase()||'IN'
  };
  if(address.streetAddress||address.addressLocality||address.addressRegion||address.postalCode)data.address=Object.fromEntries(Object.entries(address).filter(([,value])=>nonempty(value)));
  if(settings.phone1)data.telephone=settings.phone1;
  if(settings.email)data.email=settings.email;
  const areas=areaCities(settings);if(areas.length)data.areaServed=areas;
  const socials=Object.values(settings.socialLinks||{}).filter(value=>typeof value==='string'&&/^https:\/\//i.test(value));if(socials.length)data.sameAs=socials;
  const hours=openingHours(settings);if(hours.length)data.openingHoursSpecification=hours;
  if(Number.isFinite(settings.latitude)&&Number.isFinite(settings.longitude))data.geo={'@type':'GeoCoordinates',latitude:settings.latitude,longitude:settings.longitude};
  if(settings.logoUrl)data.logo=settings.logoUrl;
  if(settings.imageUrl)data.image=settings.imageUrl;
  return data;
}

export function injectSeo(html,{title,description,canonical,image,siteName,noIndex=false,structuredData=[],breadcrumbs}) {
  const parsedCanonical=new URL(canonical),segments=parsedCanonical.pathname.split('/').filter(Boolean);
  const crumbs=breadcrumbs||[{name:'Home',item:new URL('/',parsedCanonical.origin).toString()},...segments.map((segment,index)=>({name:index===segments.length-1?title:(decodeSlug(segment)?.replace(/-/g,' ')||segment).replace(/\b\w/g,char=>char.toUpperCase()),item:new URL(`/${segments.slice(0,index+1).join('/')}`,parsedCanonical.origin).toString()}))];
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
    `<meta property="og:site_name" content="${escapeHtml(siteName||'R.G. Bouncer & Bodyguard')}">`,
    '<meta property="og:locale" content="en_IN">',
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:card" content="${image?'summary_large_image':'summary'}">`,
    ...(image?[`<meta property="og:image" content="${escapeHtml(image)}">`,`<meta name="twitter:image" content="${escapeHtml(image)}">`]:[]),
    `<meta name="robots" content="${noIndex?'noindex,nofollow':'index,follow'}">`,jsonLd
  ].join('');
  const cleanHtml=html.replace(/<title[^>]*>[\s\S]*?<\/title>/i,'').replace(/<meta\s+(?:name="description"|property="og:[^"]+"|name="twitter:[^"]+"|name="robots")[^>]*>/gi,'').replace(/<link\s+rel="canonical"[^>]*>/gi,'');
  return cleanHtml.replace('</head>',`${tags}</head>`);
}

async function routeData(pathname,settings) {
  let entity=null,content=null,itemSeo={},pageSeo={},known=false,faqs=[];
  if(fixedRoutes.has(pathname)) {
    known=true;
    const page=await Page.findOne({slug:fixedRoutes.get(pathname),status:'Published'}).select('published seo').lean();
    if(page){entity=page;content=page.published;pageSeo=page.seo||{};}
    if(pathname==='/'){
      content=(await HomeContent.findOne({key:'home',status:'Published'}).select('published').lean())?.published||content;
      faqs=(await Faq.find({status:'Published'}).sort({order:1,createdAt:1}).select('published').lean()).map(item=>item.published);
    }else if(Array.isArray(content?.faqs))faqs=content.faqs;
  } else {
    const serviceMatch=pathname.match(/^\/services\/([^/]+)$/),eventMatch=pathname.match(/^\/events\/([^/]+)$/);
    const landingMatch=pathname.match(/^\/([^/]+)$/);
    if(serviceMatch){known=true;const slug=decodeSlug(serviceMatch[1]);if(slug)entity=await Service.findOne({slug,status:'Published'}).lean();content=entity?.published;itemSeo=content?.seo||{};pageSeo=(await Page.findOne({slug:'services',status:'Published'}).select('seo').lean())?.seo||{};}
    if(eventMatch){known=true;const slug=decodeSlug(eventMatch[1]);if(slug)entity=await Event.findOne({slug,status:'Published'}).lean();content=entity?.published;itemSeo=content?.seo||{};pageSeo=(await Page.findOne({slug:'events',status:'Published'}).select('seo').lean())?.seo||{};}
    if(landingMatch){known=true;const slug=decodeSlug(landingMatch[1]);if(slug)entity=await LandingPage.findOne({slug,status:'Published',published:{$ne:null}}).lean();content=entity?.published;itemSeo=content?.seo||{};const ids=content?.faqIds||[];if(ids.length)faqs=(await Faq.find({_id:{$in:ids},status:'Published'}).select('published').lean()).map(item=>item.published);}
    else if(Array.isArray(content?.faqs))faqs=content.faqs;
  }
  const isAdminApp=pathname==='/admin'||pathname.startsWith('/admin/'),missing=(!known&&!isAdminApp)||(known&&!entity&&!isAdminApp);
  const defaults=settings?.defaultSeo||{},selected=mergedSeo(defaults,pageSeo,itemSeo),businessName=settings?.businessName||'R.G. Bouncer & Bodyguard';
  const home=pathname==='/',pageTitle=home?content?.hero?.headline:content?.title||content?.heading;
  const title=limitText(selected.title||(home?`${businessName} | Security Agency in ${settings?.serviceAreas?.find(area=>typeof area==='string'&&area.trim())||'Pune'}`:`${pageTitle||pathname.split('/').filter(Boolean).pop()?.replace(/-/g,' ')||businessName} | ${businessName}`),60)||businessName;
  const description=limitText(selected.description||(home?content?.hero?.paragraph:content?.shortDescription||content?.paragraph||content?.description||content?.intro)||`Information about ${businessName}.`,160)||`Information about ${businessName}.`;
  let canonical=absoluteUrl(settings?.publicSiteUrl||'https://example.invalid',pathname);
  if(selected.canonicalUrl){try{canonical=new URL(selected.canonicalUrl,absoluteUrl(settings?.publicSiteUrl||'https://example.invalid','/')).toString();}catch{/* Keep the generated canonical URL. */}}
  const imageCandidates=[itemSeo.shareImage,pageSeo.shareImage,defaults.shareImage,settings?.logoMediaId].filter(nonempty);
  const assets=imageCandidates.length?await MediaAsset.find({_id:{$in:imageCandidates}}).select('_id url').lean():[];
  const mediaById=new Map(assets.map(asset=>[String(asset._id),asset.url]));
  const image=imageCandidates.map(id=>mediaById.get(String(id))).find(Boolean)||null;
  const jsonLd=[];
  const logoUrl=settings?.logoMediaId?mediaById.get(String(settings.logoMediaId)):null;
  const business=localBusinessData({...settings,logoUrl,imageUrl:image||logoUrl},settings?.publicSiteUrl||'https://example.invalid');if(business)jsonLd.push(business);
  if(entity instanceof Object && entity?.published?.title && pathname.startsWith('/services/')){
    const service={'@context':'https://schema.org','@type':'Service','name':entity.published.title};
    if(business)service.provider={'@id':business['@id']};
    const serviceDescription=entity.published.description||entity.published.shortDescription;if(serviceDescription)service.description=serviceDescription;
    const areas=areaCities(settings);if(areas.length)service.areaServed=areas;
    jsonLd.push(service);
  }
  const faqEntries=faqs.filter(faq=>cleanText(faq?.question)&&cleanText(faq?.answer)).map(faq=>({'@type':'Question',name:cleanText(faq.question),acceptedAnswer:{'@type':'Answer',text:cleanText(faq.answer)}}));
  if(faqEntries.length)jsonLd.push({'@context':'https://schema.org','@type':'FAQPage',mainEntity:faqEntries});
  if(isAdminApp)selected.noIndex=true;
  const origin=new URL(settings?.publicSiteUrl||'https://example.invalid').origin;
  const crumbs=[{name:'Home',item:absoluteUrl(origin,'/')}];
  if(pathname.startsWith('/services/'))crumbs.push({name:'Services',item:absoluteUrl(origin,'/services')},{name:content?.title||pathname.split('/').pop(),item:canonical});
  else if(pathname.startsWith('/events/'))crumbs.push({name:'Events',item:absoluteUrl(origin,'/events')},{name:content?.title||pathname.split('/').pop(),item:canonical});
  else if(pathname!=='/')crumbs.push({name:content?.heading||content?.title||title,item:canonical});
  return {status:missing?404:200,title,description,canonical,image,siteName:businessName,noIndex:Boolean(selected.noIndex||missing),structuredData:jsonLd,breadcrumbs:crumbs};
}

function xmlEscape(value){return escapeHtml(value);}
function snapshotParagraph(value){const text=cleanText(value);return text?`<p>${escapeHtml(text)}</p>`:'';}
function snapshotFaqs(faqs,title='Frequently Asked Questions') {
  const entries=(faqs||[]).filter(faq=>cleanText(faq?.question)&&cleanText(faq?.answer));
  if(!entries.length)return '';
  return `<section>${title?`<h2>${escapeHtml(title)}</h2>`:''}<div>${entries.map(faq=>`<details><summary>${escapeHtml(cleanText(faq.question))}</summary><p>${escapeHtml(cleanText(faq.answer))}</p></details>`).join('')}</div></section>`;
}
function snapshotServiceList(services,title='Published services') {
  if(!services.length)return '';
  return `<section><h2>${escapeHtml(title)}</h2><ul>${services.map(service=>`<li><h3><a href="/services/${encodeURIComponent(service.slug)}">${escapeHtml(service.published.title||service.slug)}</a></h3>${snapshotParagraph(service.published.shortDescription||service.published.description)}</li>`).join('')}</ul></section>`;
}
async function crawlerSnapshot(pathname) {
  let heading='',paragraph='',sections='',breadcrumb='';
  if(pathname==='/'){
    const [home,services,faqs]=await Promise.all([
      HomeContent.findOne({key:'home',status:'Published'}).select('published').lean(),
      Service.find({status:'Published'}).sort({order:1,createdAt:1}).limit(6).select('slug published.title published.shortDescription published.description').lean(),
      Faq.find({status:'Published'}).sort({order:1,createdAt:1}).select('published.question published.answer').lean()
    ]);
    heading=home?.published?.hero?.headline||'';
    paragraph=home?.published?.hero?.paragraph;
    sections=snapshotServiceList(services,'Our Services')+snapshotFaqs(faqs.map(item=>item.published));
  }else if(pathname==='/services'){
    const [page,services]=await Promise.all([
      Page.findOne({slug:'services',status:'Published'}).select('published').lean(),
      Service.find({status:'Published'}).sort({order:1,createdAt:1}).select('slug published.title published.shortDescription published.description').lean()
    ]);
    heading=page?.published?.heading||'';
    paragraph=page?.published?.paragraph;
    sections=snapshotServiceList(services);
  }else if(pathname==='/events'){
    const page=await Page.findOne({slug:'events',status:'Published'}).select('published').lean();
    const events=await Event.find({status:'Published'}).sort({'published.date':-1,createdAt:-1}).limit(12).select('slug published.title published.city published.categoryId').lean();
    const categoryIds=[...new Set(events.map(event=>event.published?.categoryId).filter(Boolean).map(String))];
    const categories=categoryIds.length?await EventCategory.find({_id:{$in:categoryIds}}).select('name').lean():[];
    const categoryById=new Map(categories.map(category=>[String(category._id),category.name]));
    heading=page?.published?.heading||'';
    paragraph=page?.published?.paragraph;
    if(events.length)sections=`<section><h2>Published events</h2><ul>${events.map(event=>`<li><h3><a href="/events/${encodeURIComponent(event.slug)}">${escapeHtml(event.published?.title||event.slug)}</a></h3>${snapshotParagraph([categoryById.get(String(event.published?.categoryId)),event.published?.city].filter(Boolean).join(' · '))}</li>`).join('')}</ul></section>`;
    else sections='<p class="empty-copy">No events are published yet.</p>';
  }else if(/^\/[^/]+$/.test(pathname)&&!fixedRoutes.has(pathname)){
    const slug=decodeSlug(pathname.slice(1));
    const page=slug?await LandingPage.findOne({slug,status:'Published',published:{$ne:null}}).select('slug published').lean():null;
    if(!page)return '';
    const content=page.published||{};
    heading=content.title||'';
    breadcrumb=`<nav aria-label="Breadcrumb"><a href="/">Home</a> &gt; <span aria-current="page">${escapeHtml(heading)}</span></nav>`;
    const intro=String(content.intro||'').split(/\n\s*\n/).map(value=>value.trim()).filter(Boolean);
    paragraph=intro.shift()||'';
    sections=intro.map(snapshotParagraph).join('');
    for(const section of content.sections||[])sections+=`<section><h2>${escapeHtml(section.heading||'')}</h2>${snapshotParagraph(section.body)}</section>`;
    if(content.areasCovered?.length)sections+=`<section><h2>Areas covered</h2><ul>${content.areasCovered.map(area=>`<li>${escapeHtml(area)}</li>`).join('')}</ul></section>`;
    const [services,faqs]=await Promise.all([
      content.serviceIds?.length?Service.find({_id:{$in:content.serviceIds},status:'Published'}).sort({order:1,createdAt:1}).select('slug published.title published.shortDescription published.description').lean():[],
      content.faqIds?.length?Faq.find({_id:{$in:content.faqIds},status:'Published'}).select('published.question published.answer').lean():[]
    ]);
    if(services.length)sections+=snapshotServiceList(services,'Related services');
    sections+=snapshotFaqs(faqs.map(item=>item.published));
    if(content.callToAction)sections+=`<p><a href="/get-a-quote">${escapeHtml(content.callToAction)}</a></p>`;
  }else{
    const serviceMatch=pathname.match(/^\/services\/([^/]+)$/),eventMatch=pathname.match(/^\/events\/([^/]+)$/);
    if(serviceMatch){
      const service=await Service.findOne({slug:decodeSlug(serviceMatch[1]),status:'Published'}).select('slug published').lean();
      if(!service)return '';
      const content=service.published||{};
      heading=content.title||'';
      paragraph=content.shortDescription||content.description;
      sections=`<section><h2>Service details</h2>${snapshotParagraph(content.description)}${content.planning?`<h2>Planning</h2>${snapshotParagraph(content.planning)}`:''}${Array.isArray(content.inclusions)&&content.inclusions.length?`<h2>What’s included</h2><ul>${content.inclusions.map(value=>`<li>${escapeHtml(value)}</li>`).join('')}</ul>`:''}${Array.isArray(content.useCases)&&content.useCases.length?`<h2>Common requirements</h2><ul>${content.useCases.map(value=>`<li>${escapeHtml(value)}</li>`).join('')}</ul>`:''}</section>`;
      sections+=snapshotFaqs(content.faqs,'');
    }else if(eventMatch){
      const event=await Event.findOne({slug:decodeSlug(eventMatch[1]),status:'Published'}).select('slug published').lean();
      if(!event)return '';
      const content=event.published||{};
      heading=content.title||'';
      const category=content.categoryId?await EventCategory.findById(content.categoryId).select('name').lean():null;
      paragraph=[category?.name,content.city].filter(Boolean).join(' · ');
      sections=`<section>${snapshotParagraph(content.description)}${content.requirements?`<h2>General requirements</h2>${snapshotParagraph(content.requirements)}`:''}</section>`;
    }else if(fixedRoutes.has(pathname)){
      const page=await Page.findOne({slug:fixedRoutes.get(pathname),status:'Published'}).select('published').lean();
      if(!page)return '';
      const content=page.published||{};
      heading=content.heading||'';
      paragraph=content.paragraph;
      if(pathname==='/about'){
        const headings={mission:'Our mission',vision:'Our vision',approach:'Our approach'};
        sections=Object.entries(headings).filter(([key])=>content[key]).map(([key,title])=>`<section><h2>${title}</h2>${snapshotParagraph(content[key])}</section>`).join('');
        for(const [key,title] of [['values','Values'],['credentials','Credentials']]){
          if(Array.isArray(content[key])&&content[key].length)sections+=`<section><h2>${title}</h2><ul>${content[key].map(value=>`<li>${escapeHtml(value)}</li>`).join('')}</ul></section>`;
        }
        if(Array.isArray(content.whyChoose)&&content.whyChoose.length)sections+=`<section><h2>Why choose R.G. Bouncer &amp; Bodyguard</h2><ul>${content.whyChoose.slice(0,6).map(point=>`<li><h3>${escapeHtml(point.title||'')}</h3>${snapshotParagraph(point.description)}</li>`).join('')}</ul></section>`;
        if(cleanText(content.psaraLicenceNumber))sections+=`<p>PSARA licence number: ${escapeHtml(content.psaraLicenceNumber)}</p>`;
        if(content.button?.label){
          const href=typeof content.button.url==='string'&&content.button.url.startsWith('/')?content.button.url:'/get-a-quote';
          sections+=`<p><a href="${escapeHtml(href)}">${escapeHtml(content.button.label)}</a></p>`;
        }
      }else if(pathname==='/team'){
        sections='';
      }else{
        sections=Object.entries(content).filter(([key,value])=>!['heading','paragraph','image'].includes(key)&&typeof value==='string'&&value.trim()).map(([key,value])=>`<section><h2>${escapeHtml(key.replace(/([A-Z])/g,' $1').replace(/^./,letter=>letter.toUpperCase()))}</h2>${snapshotParagraph(value)}</section>`).join('');
      }
      if(pathname==='/training'){
        const modules=await TrainingModule.find({status:'Published'}).sort({order:1,createdAt:1}).select('published.title published.description').lean();
        if(modules.length)sections+=`<section><h2>Training modules</h2><ul>${modules.map(item=>`<li><h3>${escapeHtml(item.published?.title||'')}</h3>${snapshotParagraph(item.published?.description)}</li>`).join('')}</ul></section>`;
      }
      if(pathname==='/team'){
        const people=await StaffProfile.find({status:'Published'}).sort({order:1,createdAt:1}).select('published.displayName published.role published.introduction published.responsibilities').lean();
        if(people.length)sections+=`<section><ul>${people.map(person=>`<li><h2>${escapeHtml(person.published?.displayName||'')}</h2>${snapshotParagraph(person.published?.role)}${snapshotParagraph(person.published?.introduction)}${Array.isArray(person.published?.responsibilities)&&person.published.responsibilities.length?`<ul>${person.published.responsibilities.map(value=>`<li>${escapeHtml(value)}</li>`).join('')}</ul>`:''}</li>`).join('')}</ul></section>`;
      }
    }
  }
  if(!heading&&!paragraph&&!sections)return '';
  return `<main>${breadcrumb}<h1>${escapeHtml(heading)}</h1>${snapshotParagraph(paragraph)}${sections}</main>`;
}
function insertCrawlerSnapshot(html,snapshot) {
  if(!snapshot)return html;
  const wrapped=`<div id="seo-snapshot">${snapshot}</div>`;
  const root=html.match(/<div\s+id="root"\s*>/i);
  if(root)return html.replace(root[0],`${root[0]}${wrapped}`);
  return html.replace('</body>',`${wrapped}</body>`);
}
export async function sitemapXml(siteUrl) {
  const [settings,pages,services,events,landingPages]=await Promise.all([
    SiteSettings.findOne({key:'main'}).select('defaultSeo').lean(),
    Page.find({status:'Published',published:{$ne:null}}).select('slug seo updatedAt firstPublishedAt createdAt').lean(),
    Service.find({status:'Published',published:{$ne:null}}).select('slug published.seo updatedAt firstPublishedAt createdAt').lean(),
    Event.find({status:'Published',published:{$ne:null}}).select('slug published.seo updatedAt firstPublishedAt createdAt').lean(),
    LandingPage.find({status:'Published',published:{$ne:null}}).select('slug published.seo updatedAt firstPublishedAt createdAt').lean()
  ]);
  const defaults=settings?.defaultSeo||{},urls=new Map();
  const addUrl=(path,item)=>urls.set(absoluteUrl(siteUrl,path),(item.updatedAt||item.firstPublishedAt||item.createdAt||new Date(0)).toISOString().slice(0,10));
  for(const page of pages){const path=page.slug==='home'?'/':`/${page.slug}`;if(!mergedSeo(defaults,{},page.seo||{}).noIndex)addUrl(path,page);}
  const sectionSeo=Object.fromEntries(pages.map(page=>[page.slug,page.seo||{}]));
  for(const item of services)if(!mergedSeo(defaults,sectionSeo.services,item.published?.seo||{}).noIndex)addUrl(`/services/${item.slug}`,item);
  for(const item of events)if(!mergedSeo(defaults,sectionSeo.events,item.published?.seo||{}).noIndex)addUrl(`/events/${item.slug}`,item);
  for(const item of landingPages){
    const seo=mergedSeo(defaults,{},item.published?.seo||{});
    if(seo.noIndex)continue;
    const generated=absoluteUrl(siteUrl,`/${item.slug}`);
    let canonical=generated;
    if(seo.canonicalUrl){try{canonical=new URL(seo.canonicalUrl,absoluteUrl(siteUrl,'/')).toString();}catch{canonical=generated;}}
    if(new URL(canonical).origin===new URL(siteUrl).origin)urls.set(canonical,(item.updatedAt||item.firstPublishedAt||item.createdAt||new Date(0)).toISOString().slice(0,10));
  }
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...urls].sort(([left],[right])=>left<right?-1:left>right?1:0).map(([url,lastmod])=>`<url><loc>${xmlEscape(url)}</loc><lastmod>${lastmod}</lastmod></url>`).join('')}</urlset>`;
}

export async function servePublicDocument(req,res,{siteUrl,html}) {
  if(req.path.startsWith('/api/'))return res.status(404).json({error:'Not found'});
  const pathname=normalizePath(req.path),settings=await SiteSettings.findOne({key:'main'}).lean();
  const metadata=await routeData(pathname,{...(settings||{}),publicSiteUrl:siteUrl});
  const previewAdmin=req.query.preview==='true'&&req.session?.adminId?await AdminUser.exists({_id:req.session.adminId,active:true}):false;
  let hasAdminDraft=false;
  if(previewAdmin&&metadata.status===404){const serviceMatch=pathname.match(/^\/services\/([^/]+)$/),eventMatch=pathname.match(/^\/events\/([^/]+)$/),landingMatch=pathname.match(/^\/([^/]+)$/);const slug=decodeSlug(serviceMatch?.[1]||eventMatch?.[1]||landingMatch?.[1]||'');const model=serviceMatch?Service:eventMatch?Event:landingMatch?LandingPage:null;if(slug&&model)hasAdminDraft=Boolean(await model.exists({slug,status:{$in:['Draft','Published']},draft:{$ne:null}}));}
  const status=hasAdminDraft?200:metadata.status;
  const snapshot=status===200&&!pathname.startsWith('/admin')?await crawlerSnapshot(pathname):'';
  return res.status(status).type('html').send(injectSeo(insertCrawlerSnapshot(html,snapshot),{...metadata,status}));
}

export async function publicRobots(siteUrl) {
  return `User-agent: *\nAllow: /\nAllow: /api/v1/public/\nDisallow: /admin\nDisallow: /api/v1/admin\nSitemap: ${absoluteUrl(siteUrl,'/sitemap.xml')}\n`;
}
