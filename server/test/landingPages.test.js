import {beforeEach,describe,it,expect} from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import session from 'express-session';
import {RateLimiterMemory} from 'rate-limiter-flexible';
import {createApp} from '../src/app.js';
import {AdminUser,Faq,LandingPage,Service,SiteSettings} from '../src/models/index.js';
import {prelaunchIssues} from '../src/services/prelaunch.js';

const env={NODE_ENV:'test',SESSION_SECRET:'test-secret-that-is-long-enough-for-validation',SESSION_MAX_AGE_MS:3600000,MONGODB_URI:process.env.MONGODB_URI,PUBLIC_SITE_URL:'http://localhost:5173'};
const app=createApp({env,rateLimitOptions:{limiterClass:RateLimiterMemory}});
const publicEnv={...env,NODE_ENV:'production',PUBLIC_SITE_URL:'https://example.test'};
const publicApp=createApp({env:publicEnv,store:new session.MemoryStore(),documentHtml:'<!doctype html><html><head><title></title></head><body><div id="root"></div></body></html>',rateLimitOptions:{limiterClass:RateLimiterMemory}});
const pageDraft=(serviceIds=[],faqIds=[])=>({title:'Landing page title',intro:'First paragraph explains the page.\n\nSecond paragraph explains what to share.',sections:[{heading:'Planning details',body:'Discuss the venue, schedule and requested responsibilities.',imageMediaId:null,imageAltText:''}],areasCovered:['Pune'],serviceIds,faqIds,callToAction:'Discuss your requirements',seo:{title:'',description:'',canonicalUrl:'',shareImage:null,noIndex:false}});
async function createAdmin(){return AdminUser.create({name:'Admin',email:'landing@example.test',passwordHash:await bcrypt.hash('correct-horse-battery',4),active:true});}
async function login(){const agent=request.agent(app);const response=await agent.post('/api/v1/admin/auth/login').set('Origin',env.PUBLIC_SITE_URL).send({email:'landing@example.test',password:'correct-horse-battery'}).expect(200);return {agent,csrf:response.body.csrfToken};}
const send=(actor,method,path,body)=>{let call=actor.agent[method](path).set('x-csrf-token',actor.csrf);if(body!==undefined)call=call.send(body);return call;};
const jsonLd=html=>[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));
beforeEach(async()=>{await createAdmin();});

describe('landing pages',()=>{
  it('keeps drafts private, rejects reserved routes and blocks owner markers at publish time',async()=>{
    const actor=await login();
    await send(actor,'post','/api/v1/admin/landing-pages',{slug:'services',draft:pageDraft()}).expect(400);
    const created=await send(actor,'post','/api/v1/admin/landing-pages',{slug:'new-local-page',order:0,draft:pageDraft()}).expect(201);
    await send(actor,'put',`/api/v1/admin/landing-pages/${created.body._id}`,{slug:'about',draft:pageDraft()}).expect(400);
    await request(app).get('/api/v1/public/landing/new-local-page').expect(404);
    await request(app).get('/api/v1/public/landing').expect(200).expect(response=>expect(response.body).toHaveLength(0));
    const marked=pageDraft();marked.sections[0].body+=' [required: confirm supported duties]';
    await send(actor,'put',`/api/v1/admin/landing-pages/${created.body._id}`,{draft:marked}).expect(200);
    await send(actor,'post',`/api/v1/admin/landing-pages/${created.body._id}/publish`).expect(422).expect(response=>expect(response.body.error).toMatch(/required owner-provided/i));
    const issues=prelaunchIssues({...publicEnv,SESSION_SECRET:'a-long-random-production-secret-value',FIRST_ADMIN_EMAIL:'admin@example.test',FIRST_ADMIN_PASSWORD:'strong-production-password',CLOUDINARY_CLOUD_NAME:'cloud',CLOUDINARY_API_KEY:'key',CLOUDINARY_API_SECRET:'secret',SMTP_HOST:'smtp.example.test',SMTP_FROM:'alerts@example.test',MONGODB_URI:'mongodb+srv://app:pass@cluster.test/db',NODE_ENV:'production'},{enquiryAlertEmail:'alerts@example.test'},[{draft:marked}]);
    expect(issues).toContain('Published or draft content contains placeholder text');
  });

  it('publishes canonical, indexable content and exposes only published related services and FAQs',async()=>{
    const actor=await login();
    const service=await Service.create({slug:'published-related-service',status:'Published',published:{title:'Related service',shortDescription:'Service intro',description:'Service details'}});
    const draftService=await Service.create({slug:'draft-related-service',status:'Draft',draft:{title:'Private service'},published:null});
    const faq=await Faq.create({slug:'published-related-faq',status:'Published',published:{question:'Published question?',answer:'Published answer.'}});
    const draftFaq=await Faq.create({slug:'draft-related-faq',status:'Draft',draft:{question:'Private question?',answer:'Private answer.'},published:null});
    const content=pageDraft([String(service._id)],[String(faq._id)]);
    const created=await send(actor,'post','/api/v1/admin/landing-pages',{slug:'pune-local-security',order:2,draft:content}).expect(201);
    await request(app).get('/api/v1/public/landing/pune-local-security').expect(404);
    await send(actor,'post',`/api/v1/admin/landing-pages/${created.body._id}/publish`).expect(200);
    const stored=await LandingPage.findById(created.body._id);stored.published.serviceIds.push(draftService._id);stored.published.faqIds.push(draftFaq._id);stored.markModified('published');await stored.save();
    const detail=await request(app).get('/api/v1/public/landing/pune-local-security').expect(200);
    expect(detail.body.content.serviceIds.map(item=>item.slug)).toEqual(['published-related-service']);
    expect(detail.body.content.faqIds.map(item=>item.content.question)).toEqual(['Published question?']);
    expect(JSON.stringify(detail.body)).not.toContain('Private');
    await request(app).get('/api/v1/public/landing').expect(200).expect(response=>expect(response.body.map(item=>item.slug)).toEqual(['pune-local-security']));
    await send(actor,'put',`/api/v1/admin/landing-pages/${created.body._id}`,{slug:'renamed-local-page',draft:content}).expect(409);
    await SiteSettings.create({key:'main',businessName:'Stored Business',serviceAreas:['Pune']});
    const document=await request(publicApp).get('/pune-local-security').set('host','example.test').expect(200);
    expect(document.text).toContain('rel="canonical" href="https://example.test/pune-local-security"');
    const title=document.text.match(/<title>([\s\S]*?)<\/title>/i)?.[1]||'';
    const description=document.text.match(/<meta name="description" content="([^"]*)"/i)?.[1]||'';
    expect(title).not.toBe('');expect(title.length).toBeLessThanOrEqual(60);
    expect(description).not.toBe('');expect(description.length).toBeLessThanOrEqual(160);
    const scripts=jsonLd(document.text);
    expect(scripts.some(value=>value['@type']==='WebPage'&&value.url==='https://example.test/pune-local-security')).toBe(true);
    expect(scripts.some(value=>value['@type']==='BreadcrumbList'&&value.itemListElement.map(item=>item.name).join('|')==='Home|Landing page title')).toBe(true);
    expect(scripts.some(value=>value['@type']==='FAQPage'&&value.mainEntity[0].name==='Published question?')).toBe(true);
    expect(document.text).toContain('Related service');
    expect(document.text).toContain('Published question?');
    expect(document.text).not.toContain('Private service');
    expect(document.text).not.toContain('Private question?');
    const snapshot=document.text.match(/<div id="seo-snapshot">([\s\S]*?)<\/div><\/div>/)?.[1]||'';
    const headingLevels=[...snapshot.matchAll(/<h([1-6])\b/g)].map(match=>Number(match[1]));
    expect(headingLevels.filter(level=>level===1)).toHaveLength(1);
    expect(headingLevels.slice(1).every((level,index)=>level-headingLevels[index]<=1)).toBe(true);
    expect(snapshot).toContain('<h2>Areas covered</h2>');
    expect(snapshot).toContain('Pune');
    await LandingPage.create({slug:'hidden-local-page',status:'Published',published:{...pageDraft(),seo:{noIndex:true}}});
    const sitemap=await request(publicApp).get('/sitemap.xml').set('host','example.test').expect(200);
    expect(sitemap.text).toContain('<loc>https://example.test/pune-local-security</loc>');
    expect(sitemap.text).toMatch(/<loc>https:\/\/example\.test\/pune-local-security<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    expect(sitemap.text).not.toContain('hidden-local-page');
    await send(actor,'delete',`/api/v1/admin/landing-pages/${created.body._id}`).expect(409);
  });
});
