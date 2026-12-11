import {describe,it,expect} from 'vitest';
import request from 'supertest';
import session from 'express-session';
import {createApp} from '../src/app.js';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import {Event,HomeContent,Page,Service,SiteSettings} from '../src/models/index.js';
import {injectSeo,publicRobots} from '../src/services/publicSeo.js';
import {prelaunchIssues} from '../src/services/prelaunch.js';

const env={NODE_ENV:'production',PORT:5000,MONGODB_URI:process.env.MONGODB_URI,SESSION_SECRET:process.env.SESSION_SECRET,SESSION_MAX_AGE_MS:3600000,PUBLIC_SITE_URL:'https://example.test',CLOUDINARY_CLOUD_NAME:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',SMTP_HOST:'smtp.example.test',SMTP_PORT:587,SMTP_SECURE:false,SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'alerts@example.test',FIRST_ADMIN_NAME:'Test',FIRST_ADMIN_EMAIL:'test@example.test',FIRST_ADMIN_PASSWORD:'a-long-password-for-test'};
const appForSeo=()=>createApp({env,store:new session.MemoryStore(),documentHtml:'<!doctype html><html><head><title></title></head><body><div id="root"></div></body></html>',rateLimitOptions:{limiterClass:RateLimiterMemory}});

describe('public document metadata',()=>{
  it('escapes metadata and inserts canonical sharing tags without replacing the app shell',()=>{
    const html=injectSeo('<html><head><title></title></head><body><div id="root"></div></body></html>',{title:'A & B <security>',description:'A "description"',canonical:'https://example.test/events/a',image:'https://cdn.test/a.jpg'});
    expect(html).toContain('<title>A &amp; B &lt;security&gt;</title>');
    expect(html).toContain('content="A &quot;description&quot;"');
    expect(html).toContain('rel="canonical" href="https://example.test/events/a"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('<div id="root"></div>');
  });
  it('points robots.txt to the generated sitemap and keeps admin/API disallowed',async()=>{
    const text=await publicRobots('https://example.test');
    expect(text).toContain('Disallow: /admin');
    expect(text).toContain('Disallow: /api');
    expect(text).toContain('Sitemap: https://example.test/sitemap.xml');
  });
  it('serves production deep links with page metadata, a not-found status, and a generated sitemap',async()=>{
    await Page.create({slug:'about',status:'Published',draft:null,published:{heading:'About us',paragraph:'A page introduction.'},firstPublishedAt:new Date(),seo:{title:'About the company',description:'About page',canonicalUrl:'',noIndex:false}});
    const app=appForSeo();
    const about=await request(app).get('/about');
    expect(about.status).toBe(200);
    expect(about.text).toContain('<title>About the company</title>');
    const missing=await request(app).get('/missing-page');
    expect(missing.status).toBe(404);
    expect(missing.text).toContain('id="root"');
    expect(missing.text).toContain('noindex,nofollow');
    const sitemap=await request(app).get('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.text).toContain('https://example.test/about');
    expect((await request(app).get('/robots.txt')).text).toContain('https://example.test/sitemap.xml');
  });
  it('injects home metadata at /, emits stored business data, and applies production security headers',async()=>{
    await SiteSettings.create({key:'main',businessName:'Stored Business',address:'Warje, Pune, Maharashtra',phone1:'+91 88061 06752',defaultSeo:{title:'Site default',description:'Default description'}});
    await Page.create({slug:'home',status:'Published',published:{heading:'Home'},seo:{title:'Home SEO',description:'Home description'}});
    await HomeContent.create({key:'home',status:'Published',published:{hero:{headline:'Welcome'}}});
    const response=await request(appForSeo()).get('/');
    expect(response.status).toBe(200);expect(response.text).toContain('<title>Home SEO</title>');expect(response.text).toContain('Stored Business');expect(response.headers['content-security-policy']).toContain('https://res.cloudinary.com');expect(response.headers['content-security-policy']).toContain('https://fonts.googleapis.com');expect(response.headers['content-security-policy']).toContain('https://maps.google.com');expect(response.headers['x-content-type-options']).toBe('nosniff');
    const scripts=[...response.text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));expect(scripts.some(value=>value['@type']==='LocalBusiness'&&value.name==='Stored Business')).toBe(true);
  });
  it('uses section SEO as detail fallback and emits Service JSON-LD only for a published service',async()=>{
    await SiteSettings.create({key:'main',businessName:'Stored Business',serviceAreas:['Pune']});
    await Page.create({slug:'services',status:'Published',published:{heading:'Services'},seo:{title:'Services SEO title',description:'Services SEO description'}});
    await Service.create({slug:'close-protection',status:'Published',published:{title:'Close protection',shortDescription:'Stored short description',description:'Stored full description',seo:{title:'',description:'',noIndex:false}}});
    const response=await request(appForSeo()).get('/services/close-protection');expect(response.status).toBe(200);expect(response.text).toContain('<title>Services SEO title</title>');expect(response.text).toContain('content="Services SEO description"');
    const scripts=[...response.text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));expect(scripts.some(value=>value['@type']==='Service'&&value.name==='Close protection'&&value.areaServed[0]==='Pune')).toBe(true);
    const sitemap=await request(appForSeo()).get('/sitemap.xml');expect(sitemap.text).toContain('/services/close-protection');
  });
  it('keeps draft and archived content out of public URLs and the sitemap',async()=>{
    await Service.create({slug:'unpublished-service',status:'Draft',draft:{title:'Draft only'}});
    await Event.create({slug:'old-event',status:'Archived',published:{title:'Archived only'}});
    await Service.create({slug:'hidden-service',status:'Published',published:{title:'Hidden',seo:{noIndex:true}}});
    const app=appForSeo();for(const path of ['/services/unpublished-service','/events/old-event','/not-a-route']){const response=await request(app).get(path);expect(response.status).toBe(404);expect(response.text).toContain('noindex,nofollow');}
    const sitemap=await request(app).get('/sitemap.xml');expect(sitemap.text).not.toContain('unpublished-service');expect(sitemap.text).not.toContain('old-event');expect(sitemap.text).not.toContain('hidden-service');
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
