import {describe,it,expect} from 'vitest';
import request from 'supertest';
import session from 'express-session';
import {createApp} from '../src/app.js';
import {Page} from '../src/models/index.js';
import {injectSeo,publicRobots} from '../src/services/publicSeo.js';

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
    const app=createApp({env:{NODE_ENV:'production',PORT:5000,MONGODB_URI:process.env.MONGODB_URI,SESSION_SECRET:process.env.SESSION_SECRET,SESSION_MAX_AGE_MS:3600000,PUBLIC_SITE_URL:'https://example.test',CLOUDINARY_CLOUD_NAME:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',SMTP_HOST:'',SMTP_PORT:587,SMTP_SECURE:false,SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'',FIRST_ADMIN_NAME:'Test',FIRST_ADMIN_EMAIL:'test@example.test',FIRST_ADMIN_PASSWORD:'a-long-password-for-test'},store:new session.MemoryStore()});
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
});
