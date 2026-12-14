import {describe,it,expect} from 'vitest';
import {readFile} from 'node:fs/promises';
import request from 'supertest';
import session from 'express-session';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import {createApp} from '../src/app.js';
import {Event,Faq,HomeContent,MediaAsset,Page,Service,SiteSettings} from '../src/models/index.js';
import {injectSeo,publicRobots, sitemapXml} from '../src/services/publicSeo.js';
import {prelaunchIssues} from '../src/services/prelaunch.js';
import {routeTitles,writeSeoField} from '../scripts/seo-apply.js';

const env={NODE_ENV:'production',PORT:5000,MONGODB_URI:process.env.MONGODB_URI,SESSION_SECRET:process.env.SESSION_SECRET,SESSION_MAX_AGE_MS:3600000,PUBLIC_SITE_URL:'https://example.test',CLOUDINARY_CLOUD_NAME:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',SMTP_HOST:'smtp.example.test',SMTP_PORT:587,SMTP_SECURE:false,SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'alerts@example.test',FIRST_ADMIN_NAME:'Test',FIRST_ADMIN_EMAIL:'test@example.test',FIRST_ADMIN_PASSWORD:'a-long-password-for-test'};
const appForSeo=()=>createApp({env,store:new session.MemoryStore(),documentHtml:'<!doctype html><html><head><title></title></head><body><div id="root"></div></body></html>',rateLimitOptions:{limiterClass:RateLimiterMemory}});
const get=(app,path)=>request(app).get(path).set('host','example.test');
const jsonLd=html=>[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));
const meta=(html,selector)=>html.match(new RegExp(`<meta ${selector} content="([^"]*)"`, 'i'))?.[1]||'';
const decodeHtml=value=>value.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');

describe('public document metadata',()=>{
  it('escapes metadata and JSON-LD without replacing the app shell',()=>{
    const html=injectSeo('<html><head><title></title></head><body><div id="root"></div></body></html>',{title:'A & B <security>',description:'A "description"',canonical:'https://example.test/events/a',image:'https://cdn.test/a.jpg',siteName:'Stored Business',structuredData:[{'@type':'Thing',name:'</script><script>alert(1)</script>'}]});
    expect(html).toContain('<title>A &amp; B &lt;security&gt;</title>');
    expect(html).toContain('content="A &quot;description&quot;"');
    expect(html).toContain('rel="canonical" href="https://example.test/events/a"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('name="twitter:image"');
    expect(html).toContain('property="og:site_name" content="Stored Business"');
    expect(html).toContain('property="og:locale" content="en_IN"');
    expect(html).toContain('twitter:card" content="summary_large_image"');
    expect(html).toContain('<div id="root"></div>');
    expect(jsonLd(html).some(value=>value.name==='</script><script>alert(1)</script>')).toBe(true);
  });

  it('outputs the exact crawl rules and keeps the public API allowed',async()=>{
    expect(await publicRobots('https://example.test')).toBe('User-agent: *\nAllow: /\nAllow: /api/v1/public/\nDisallow: /admin\nDisallow: /api/v1/admin\nSitemap: https://example.test/sitemap.xml\n');
    expect((await publicRobots('https://example.test')).split('\n')).not.toContain('Disallow: /api/v1/public');
  });

  it('provides non-empty length-limited metadata and a crawl snapshot for every public route',async()=>{
    await SiteSettings.create({key:'main',businessName:'Stored Business',serviceAreas:['Pune']});
    const slugs=['home','about','services','events','training','team','contact','get-a-quote','privacy'];
    await Page.insertMany(slugs.map(slug=>({slug,status:'Published',draft:null,published:{heading:`${slug} heading`,paragraph:'A useful published introduction for this page.'},seo:{title:'',description:'',canonicalUrl:'',noIndex:false}})));
    await HomeContent.create({key:'home',status:'Published',published:{hero:{headline:'Homepage headline',paragraph:'Homepage paragraph with useful information.'}}});
    await Service.create({slug:'test-service',status:'Published',published:{title:'Test service',shortDescription:'Service introduction.',description:'Full service description.',faqs:[{question:'Service question?',answer:'Service answer.'}]}});
    await Event.create({slug:'test-event',status:'Published',published:{title:'Test event',city:'Pune',description:'Event introduction.'}});
    const routes=['/','/about','/services','/events','/training','/team','/contact','/get-a-quote','/privacy','/services/test-service','/events/test-event','/admin','/not-found'];
    const app=appForSeo();
    for(const path of routes){
      const response=await get(app,path);
      const title=decodeHtml(response.text.match(/<title>([\s\S]*?)<\/title>/i)?.[1]||'');
      const description=decodeHtml(meta(response.text,'name="description"'));
      expect(title,`${path} title`).not.toBe('');
      expect(title.length,`${path} title length`).toBeLessThanOrEqual(60);
      expect(description,`${path} description`).not.toBe('');
      expect(description.length,`${path} description length`).toBeLessThanOrEqual(160);
      expect(response.text).toContain('property="og:title"');
      expect(response.text).toContain('property="og:description"');
      expect(response.text).toContain('property="og:url"');
      expect(response.text).toContain('property="og:site_name"');
      expect(response.text).toContain('property="og:locale" content="en_IN"');
      expect(response.text).toContain('name="twitter:title"');
      expect(response.text).toContain('name="twitter:description"');
      if(path==='/')expect(title).toBe('Stored Business | Security Agency in Pune');
    }
    for(const path of ['/','/services','/events','/services/test-service']){
      const response=await get(app,path);
      const snapshot=response.text.match(/<div id="seo-snapshot">([\s\S]*?)<\/div><\/div>/)?.[1]||'';
      expect(snapshot,`${path} snapshot`).not.toBe('');
      const headings=[...snapshot.matchAll(/<h([1-6])\b/g)].map(match=>Number(match[1]));
      expect(headings.filter(level=>level===1),`${path} h1 count`).toHaveLength(1);
      expect(headings[0],`${path} first heading`).toBe(1);
      expect(headings.slice(1).every((level,index)=>level-headings[index]<=1),`${path} heading hierarchy`).toBe(true);
    }
    const serviceListing=(await get(app,'/services')).text;
    expect(serviceListing).toContain('href="/services/test-service"');
    const serviceSnapshot=(await get(app,'/services/test-service')).text;
    expect(serviceSnapshot).toContain('Service question?');
  });

  it('uses item SEO before section defaults and emits Service, FAQ, and Breadcrumb JSON-LD',async()=>{
    await SiteSettings.create({key:'main',businessName:'Stored Business',serviceAreas:['Pune']});
    await Page.create({slug:'services',status:'Published',published:{heading:'Services',paragraph:'Services introduction.'},seo:{title:'Services SEO title',description:'Services SEO description',noIndex:false}});
    await Service.create({slug:'close-protection',status:'Published',published:{title:'Close protection',shortDescription:'Stored short description',description:'Stored full description',seo:{title:'',description:'',noIndex:false},faqs:[{question:'Published question?',answer:'Published answer.'},{question:'',answer:'Incomplete'}]}});
    const response=await get(appForSeo(),'/services/close-protection');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>Services SEO title</title>');
    expect(response.text).toContain('content="Services SEO description"');
    const scripts=jsonLd(response.text);
    expect(scripts.some(value=>value['@type']==='Service'&&value.name==='Close protection'&&value.areaServed[0]['@type']==='City'&&value.areaServed[0].name==='Pune')).toBe(true);
    expect(scripts.some(value=>value['@type']==='FAQPage'&&value.mainEntity.length===1)).toBe(true);
    const breadcrumbs=scripts.find(value=>value['@type']==='BreadcrumbList').itemListElement;
    expect(breadcrumbs.map(item=>item.name)).toEqual(['Home','Services','Close protection']);
    expect(breadcrumbs.map(item=>item.item)).toEqual(['https://example.test/','https://example.test/services','https://example.test/services/close-protection']);
    const sitemap=await get(appForSeo(),'/sitemap.xml');
    expect(sitemap.text).toContain('/services/close-protection');
  });

  it('includes complete LocalBusiness data and published homepage FAQs only',async()=>{
    const logo=await MediaAsset.create({url:'https://cdn.test/logo.png',publicId:'seo-logo',name:'Logo',size:120,type:'image/png'});
    const defaultImage=await MediaAsset.create({url:'https://cdn.test/default.webp',publicId:'seo-default',name:'Default share image',size:120,type:'image/webp'});
    await SiteSettings.create({key:'main',businessName:'Stored Business',address:'Warje, Pune',streetAddress:'12 Test Road',addressLocality:'Pune',addressRegion:'Maharashtra',postalCode:'411058',addressCountry:'IN',latitude:18.49,longitude:73.83,hours:{monday:{open:'9:00 AM',close:'5:00 PM'}},serviceAreas:['Pune','Warje'],socialLinks:{facebook:'https://facebook.example/business',legacy:'http://example.test'},logoMediaId:logo._id,defaultSeo:{shareImage:defaultImage._id}});
    await Page.create({slug:'home',status:'Published',published:{heading:'Home'},seo:{title:'',description:'',noIndex:false}});
    await HomeContent.create({key:'home',status:'Published',published:{hero:{headline:'Welcome',paragraph:'A published homepage description.'}}});
    await Faq.create({slug:'published-faq',status:'Published',published:{question:'Published FAQ?',answer:'Published answer <script>alert(1)</script>.'}});
    await Faq.create({slug:'draft-faq',status:'Draft',draft:{question:'Draft FAQ?',answer:'Draft answer.'}});
    const response=await get(appForSeo(),'/');
    const scripts=jsonLd(response.text);
    const business=scripts.find(value=>value['@type']==='LocalBusiness');
    expect(business.address).toEqual({'@type':'PostalAddress',streetAddress:'12 Test Road',addressLocality:'Pune',addressRegion:'Maharashtra',postalCode:'411058',addressCountry:'IN'});
    expect(business.areaServed).toEqual([{'@type':'City',name:'Pune'},{'@type':'City',name:'Warje'}]);
    expect(business.geo).toEqual({'@type':'GeoCoordinates',latitude:18.49,longitude:73.83});
    expect(business.openingHoursSpecification).toEqual([{'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/Monday',opens:'09:00',closes:'17:00'}]);
    expect(business.logo).toBe('https://cdn.test/logo.png');
    expect(business.image).toBe('https://cdn.test/default.webp');
    expect(business.sameAs).toEqual(['https://facebook.example/business']);
    const faq=scripts.find(value=>value['@type']==='FAQPage');
    expect(faq.mainEntity).toEqual([{'@type':'Question',name:'Published FAQ?',acceptedAnswer:{'@type':'Answer',text:'Published answer <script>alert(1)</script>.'}}]);
    expect(response.text).not.toContain('<script>alert(1)</script>');
  });

  it('uses page, default and logo images as share-image fallbacks',async()=>{
    const media=async(name)=>MediaAsset.create({url:`https://cdn.test/${name}.png`,publicId:`seo-${name}`,name,size:100,type:'image/png'});
    const pageImage=await media('page');
    const itemImage=await media('item');
    const logo=await media('logo');
    const defaultImage=await media('default');
    await SiteSettings.create({key:'main',businessName:'Stored Business',logoMediaId:logo._id,defaultSeo:{shareImage:defaultImage._id}});
    await Page.create({slug:'services',status:'Published',published:{heading:'Services',paragraph:'Services information.'},seo:{shareImage:pageImage._id,noIndex:false}});
    await Service.create({slug:'with-image',status:'Published',published:{title:'Service with item image',description:'Details.',seo:{shareImage:itemImage._id,noIndex:false}}});
    await Service.create({slug:'without-item-image',status:'Published',published:{title:'Service with section image',description:'Details.',seo:{noIndex:false}}});
    await Page.create({slug:'about',status:'Published',published:{heading:'About',paragraph:'About information.'},seo:{noIndex:false}});
    const app=appForSeo();
    const item=await get(app,'/services/with-image');
    expect(item.text).toContain(`property="og:image" content="https://cdn.test/item.png"`);
    const page=await get(app,'/services/without-item-image');
    expect(page.text).toContain(`property="og:image" content="https://cdn.test/page.png"`);
    const about=await get(app,'/about');
    expect(about.text).toContain(`property="og:image" content="https://cdn.test/default.png"`);
    await SiteSettings.updateOne({key:'main'},{$set:{'defaultSeo.shareImage':null}});
    const logoFallback=await get(app,'/about');
    expect(logoFallback.text).toContain(`property="og:image" content="https://cdn.test/logo.png"`);
  });

  it('adds updatedAt lastmod dates and keeps sitemap URLs sorted and indexable only',async()=>{
    const timestamp=new Date('2026-04-03T19:12:00Z');
    await Page.create({slug:'about',status:'Published',published:{heading:'About'},seo:{noIndex:false},createdAt:timestamp,updatedAt:timestamp});
    await Page.create({slug:'training',status:'Published',published:{heading:'Training'},seo:{noIndex:false},updatedAt:timestamp});
    await Page.create({slug:'team',status:'Published',published:{heading:'Team'},seo:{noIndex:false},updatedAt:timestamp});
    await Page.create({slug:'future-landing-page',status:'Published',published:{heading:'Future landing page'},seo:{noIndex:false},updatedAt:timestamp});
    await Page.create({slug:'hidden-page',status:'Published',published:{heading:'Hidden'},seo:{noIndex:true}});
    await Page.create({slug:'unpublished-page',status:'Published',published:null,seo:{noIndex:false}});
    await Service.create({slug:'published-service',status:'Published',published:{title:'Public',seo:{noIndex:false}},updatedAt:timestamp});
    await Service.create({slug:'empty-published-service',status:'Published',published:null});
    await Service.create({slug:'draft-service',status:'Draft',draft:{title:'Draft'}});
    await Event.create({slug:'published-event',status:'Published',published:{title:'Public event'},updatedAt:timestamp});
    const xml=await sitemapXml('https://example.test');
    const locations=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match=>match[1]);
    expect(locations).toEqual([...locations].sort());
    expect(xml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)).toHaveLength(locations.length);
    expect(xml).toContain('<lastmod>2026-04-03</lastmod>');
    expect(xml).toContain('/services/published-service');
    expect(xml).toContain('/events/published-event');
    expect(xml).toContain('/training');
    expect(xml).toContain('/team');
    expect(xml).toContain('/future-landing-page');
    expect(xml).not.toContain('hidden-page');
    expect(xml).not.toContain('unpublished-page');
    expect(xml).not.toContain('draft-service');
    expect(xml).not.toContain('empty-published-service');
  });

  it('redirects noncanonical production public URLs but leaves API and admin paths untouched',async()=>{
    const app=appForSeo();
    const wrongHost=await request(app).get('/about').set('host','wrong.example');
    expect(wrongHost.status).toBe(301);
    expect(wrongHost.headers.location).toBe('https://example.test/about');
    const trailing=await request(app).get('/about/').set('host','example.test');
    expect(trailing.status).toBe(301);
    expect(trailing.headers.location).toBe('https://example.test/about');
    const uppercase=await request(app).get('/ABOUT').set('host','example.test');
    expect(uppercase.status).toBe(301);
    expect(uppercase.headers.location).toBe('https://example.test/about');
    const api=await request(app).get('/api/v1/health').set('host','wrong.example');
    expect(api.status).toBe(200);
    const admin=await request(app).get('/admin').set('host','wrong.example');
    expect(admin.status).toBe(200);
  });

  it('fills only empty SEO values and leaves editor values untouched, including in dry-run mode',async()=>{
    const page=await Page.create({slug:'about',status:'Published',published:{heading:'About'},seo:{title:'Admin title',description:''}});
    expect(await writeSeoField(Page,page._id,'seo.title','Generated title')).toBe(false);
    expect(await writeSeoField(Page,page._id,'seo.description','Generated description',true)).toBe(true);
    expect((await Page.findById(page._id).lean()).seo.description).toBe('');
    expect(await writeSeoField(Page,page._id,'seo.description','Generated description')).toBe(true);
    expect(await writeSeoField(Page,page._id,'seo.description','Another generated description')).toBe(false);
    const saved=await Page.findById(page._id).lean();
    expect(saved.seo.title).toBe('Admin title');
    expect(saved.seo.description).toBe('Generated description');
  });

  it('reads its fixed and service titles from the SEO keyword map and preserves saved service SEO',async()=>{
    const markdown=await readFile(new URL('../../docs/SEO.md',import.meta.url),'utf8');
    const titles=routeTitles(markdown);
    expect(titles.get('/')).toBe('Security Agency & Bouncer Services in Pune | R.G. Bouncer');
    expect(titles.get('/services/event-security')).toBe('Event Security Services in Pune | R.G. Bouncer');
    const service=await Service.create({slug:'existing-service',status:'Published',published:{title:'Existing Service',seo:{title:'Admin service title',description:''}},draft:{title:'Draft service',seo:{title:'',description:''}}});
    expect(await writeSeoField(Service,service._id,'published.seo.title','Generated service title')).toBe(false);
    expect(await writeSeoField(Service,service._id,'draft.seo.title','Generated draft title')).toBe(true);
    expect(await writeSeoField(Service,service._id,'draft.seo.description','Generated draft description')).toBe(true);
    const saved=await Service.findById(service._id).lean();
    expect(saved.published.seo.title).toBe('Admin service title');
    expect(saved.draft.seo).toEqual({title:'Generated draft title',description:'Generated draft description'});
  });

  it('keeps draft and archived content out of public URLs and the sitemap',async()=>{
    await Service.create({slug:'unpublished-service',status:'Draft',draft:{title:'Draft only'}});
    await Event.create({slug:'old-event',status:'Archived',published:{title:'Archived only'}});
    await Service.create({slug:'hidden-service',status:'Published',published:{title:'Hidden',seo:{noIndex:true}}});
    const app=appForSeo();for(const path of ['/services/unpublished-service','/events/old-event','/not-a-route']){const response=await get(app,path);expect(response.status).toBe(404);expect(response.text).toContain('noindex,nofollow');}
    const sitemap=await get(app,'/sitemap.xml');expect(sitemap.text).not.toContain('unpublished-service');expect(sitemap.text).not.toContain('old-event');expect(sitemap.text).not.toContain('hidden-service');
  });

  it('blocks prelaunch when sample secrets, placeholder copy, SMTP or alert recipient remain',()=>{
    const issues=prelaunchIssues({...env,NODE_ENV:'development',SESSION_SECRET:'replace-with-at-least-32-random-characters',FIRST_ADMIN_PASSWORD:'change-this-password',FIRST_ADMIN_EMAIL:'admin@example.com',SMTP_HOST:'',SMTP_FROM:''},{enquiryAlertEmail:''},[{published:{text:'[PRIVACY POLICY TEXT REQUIRED]'}}]);
    expect(issues.join(' ')).toContain('placeholder text');expect(issues.join(' ')).toContain('enquiryAlertEmail');expect(issues.join(' ')).toContain('Cloudinary');
    const ready={...env,MONGODB_URI:'mongodb+srv://app:secret@cluster.rg.test/db',PUBLIC_SITE_URL:'https://rg.test',SESSION_SECRET:'random-session-value-longer-than-thirty-two-characters',FIRST_ADMIN_EMAIL:'admin@rg.test',FIRST_ADMIN_PASSWORD:'another-strong-production-password',CLOUDINARY_CLOUD_NAME:'rg-live',CLOUDINARY_API_KEY:'live-key',CLOUDINARY_API_SECRET:'live-secret',SMTP_HOST:'smtp.rg.test',SMTP_FROM:'alerts@rg.test'};
    expect(prelaunchIssues(ready,{enquiryAlertEmail:'alerts@rg.test'},[{published:{paragraph:'A neutral published introduction.'}}])).toEqual([]);
    const runtime={...ready,FIRST_ADMIN_NAME:undefined,FIRST_ADMIN_EMAIL:undefined,FIRST_ADMIN_PASSWORD:undefined};
    expect(prelaunchIssues(runtime,{enquiryAlertEmail:'alerts@rg.test'},[{published:{paragraph:'A neutral published introduction.'}}])).toEqual([]);
  });
});
