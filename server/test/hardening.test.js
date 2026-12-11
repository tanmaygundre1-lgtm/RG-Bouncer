import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import session from 'express-session';
import bcrypt from 'bcrypt';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { AdminUser, Event, Lead, Service } from '../src/models/index.js';
import { loadEnv } from '../src/config/env.js';
import { createInFlightLimit, createSemaphore } from '../src/middleware/requestGuards.js';
import { EventEmitter } from 'node:events';

const baseEnv={
  NODE_ENV:'test',
  SESSION_SECRET:'test-secret-that-is-long-enough-for-validation',
  SESSION_MAX_AGE_MS:7200000,
  MONGODB_URI:process.env.MONGODB_URI,
  PUBLIC_SITE_URL:'http://localhost:5173',
  PORT:5000,
  TRUST_PROXY_HOPS:1
};
const origin={Origin:baseEnv.PUBLIC_SITE_URL};
const rateLimitOptions={limiterClass:RateLimiterMemory};
const submission=(serviceId,channel='form')=>({name:'Customer Name',phone:'+91 98765 43210',serviceId:String(serviceId),location:'Pune',details:'Need two guards',source:'contact_page',channel});

function createTestApp(overrides={}) {
  const store=new session.MemoryStore();
  return {app:createApp({env:{...baseEnv,...overrides},store,rateLimitOptions}),store};
}

async function createAdmin(email='owner@example.com') {
  return AdminUser.create({name:'Owner',email,passwordHash:await bcrypt.hash('correct-horse-battery',4)});
}

async function login(app,email='owner@example.com') {
  const agent=request.agent(app);
  const response=await agent.post('/api/v1/admin/auth/login').set(origin).send({email,password:'correct-horse-battery'}).expect(200);
  return {agent,csrf:response.body.csrfToken,response};
}

describe('production hardening',()=>{
  beforeEach(async()=>{
    await Service.create({slug:'event-security',status:'Published',published:{title:'Event Security'}});
  });

  it('limits public GET requests to 120 per minute and returns Retry-After',async()=>{
    const {app}=createTestApp();
    for(let i=0;i<120;i++){
      const response=await request(app).get('/api/v1/public/faqs').expect(200);
      if(i===0)expect(response.headers['cache-control']).toBe('public, max-age=60');
    }
    await request(app).get('/api/v1/public/faqs').expect(429).expect(response=>expect(response.headers['retry-after']).toBeTruthy());
  });

  it('limits both lead channels before a rejected request can query its service',async()=>{
    const {app}=createTestApp();
    const service=await Service.findOne({slug:'event-security'});
    const lookup=vi.spyOn(Service,'findOne');
    for(let i=0;i<5;i++)await request(app).post('/api/v1/public/leads').set(origin).send(submission(service.id)).expect(201);
    const lookupCount=lookup.mock.calls.length;
    await request(app).post('/api/v1/public/leads').set(origin).send(submission(service.id)).expect(429).expect(response=>expect(response.headers['retry-after']).toBeTruthy());
    expect(lookup).toHaveBeenCalledTimes(lookupCount);
    for(let i=0;i<15;i++)await request(app).post('/api/v1/public/leads').set(origin).send(submission(service.id,'whatsapp')).expect(201);
    await request(app).post('/api/v1/public/leads').set(origin).send(submission(service.id,'whatsapp')).expect(429).expect(response=>expect(response.headers['retry-after']).toBeTruthy());
    expect(await Lead.countDocuments()).toBe(20);
    lookup.mockRestore();
  });

  it('limits login failures by IP and by account, increasing Retry-After for repeated account attempts',async()=>{
    const {app}=createTestApp();
    await createAdmin();
    for(let i=0;i<5;i++){
      await request(app).post('/api/v1/admin/auth/login').set(origin).send({email:'owner@example.com',password:'incorrect'}).expect(401);
    }
    await request(app).post('/api/v1/admin/auth/login').set(origin).send({email:'owner@example.com',password:'incorrect'}).expect(429).expect(response=>expect(response.headers['retry-after']).toBeTruthy());

    const {app:accountApp}=createTestApp();
    await createAdmin('account@example.com');
    for(let i=0;i<10;i++){
      await request(accountApp).post('/api/v1/admin/auth/login').set(origin).set('x-forwarded-for',`203.0.113.${i+1}`).send({email:'account@example.com',password:'incorrect'}).expect(401);
    }
    const first=await request(accountApp).post('/api/v1/admin/auth/login').set(origin).set('x-forwarded-for','203.0.113.50').send({email:'account@example.com',password:'incorrect'}).expect(429);
    const second=await request(accountApp).post('/api/v1/admin/auth/login').set(origin).set('x-forwarded-for','203.0.113.51').send({email:'account@example.com',password:'incorrect'}).expect(429);
    expect(first.headers['retry-after']).toBe('1');
    expect(Number(second.headers['retry-after'])).toBeGreaterThan(Number(first.headers['retry-after']));
  });

  it('limits each admin session to 300 requests per minute and marks responses no-store',async()=>{
    const {app}=createTestApp();
    await createAdmin();
    const actor=await login(app);
    for(let i=0;i<300;i++){
      const response=await actor.agent.get('/api/v1/admin/auth/me').expect(200);
      if(i===0)expect(response.headers['cache-control']).toBe('no-store');
    }
    await actor.agent.get('/api/v1/admin/auth/me').expect(429).expect(response=>expect(response.headers['retry-after']).toBeTruthy());
  });

  it('runs bcrypt for unknown emails as it does for an existing account with a wrong password',async()=>{
    const {app}=createTestApp();
    const user=await createAdmin();
    const compare=vi.spyOn(bcrypt,'compare');
    await request(app).post('/api/v1/admin/auth/login').set(origin).set('x-forwarded-for','198.51.100.1').send({email:'unknown@example.com',password:'incorrect'}).expect(401);
    await request(app).post('/api/v1/admin/auth/login').set(origin).set('x-forwarded-for','198.51.100.2').send({email:user.email,password:'incorrect'}).expect(401);
    expect(compare).toHaveBeenCalledTimes(2);
    expect(compare.mock.calls[0][1]).toMatch(/^\$2[aby]\$12\$/);
    expect(compare.mock.calls[1][1]).toBe(user.passwordHash);
    compare.mockRestore();
  });

  it('requires and verifies the current password for an own-account password change',async()=>{
    const {app}=createTestApp();
    const user=await createAdmin();
    const actor=await login(app);
    const otherSession=await login(app);
    const path=`/api/v1/admin/users/${user.id}/reset-password`;
    await actor.agent.post(path).set('x-csrf-token',actor.csrf).send({password:'new-secure-password'}).expect(400);
    await actor.agent.post(path).set('x-csrf-token',actor.csrf).send({password:'new-secure-password',currentPassword:'incorrect'}).expect(403);
    await actor.agent.post(path).set('x-csrf-token',actor.csrf).send({password:'new-secure-password',currentPassword:'correct-horse-battery'}).expect(204);
    await expect(bcrypt.compare('new-secure-password',(await AdminUser.findById(user.id).select('+passwordHash')).passwordHash)).resolves.toBe(true);
    await otherSession.agent.get('/api/v1/admin/auth/me').expect(401);
  });

  it('destroys a session after its absolute 12-hour lifetime',async()=>{
    const {app,store}=createTestApp();
    const user=await createAdmin();
    const actor=await login(app,user.email);
    const cookie=decodeURIComponent(actor.response.headers['set-cookie'][0].split(';')[0].slice('rg.sid='.length));
    const sessionId=cookie.slice(2,cookie.lastIndexOf('.'));
    const stored=await new Promise((resolve,reject)=>store.get(sessionId,(error,value)=>error?reject(error):resolve(value)));
    expect(stored.absoluteExpiresAt).toBeGreaterThan(Date.now());
    stored.absoluteExpiresAt=Date.now()-1;
    await new Promise((resolve,reject)=>store.set(sessionId,stored,error=>error?reject(error):resolve()));
    await actor.agent.get('/api/v1/admin/auth/me').expect(401);
  });

  it('rejects unsafe map URLs and non-JSON API bodies',async()=>{
    const {app}=createTestApp();
    const user=await createAdmin();
    const actor=await login(app,user.email);
    for(const mapEmbedUrl of ['javascript:alert(1)','data:text/html,unsafe']){
      await actor.agent.put('/api/v1/admin/settings').set('x-csrf-token',actor.csrf).send({mapEmbedUrl}).expect(400);
    }
    await actor.agent.put('/api/v1/admin/settings').set('x-csrf-token',actor.csrf).send({socialLinks:{facebook:'http://example.test'}}).expect(400);
    await request(app).post('/api/v1/public/leads').set(origin).set('Content-Type','text/plain').send('not-json').expect(415);
  });

  it('rejects query strings longer than 1000 characters',async()=>{
    const {app}=createTestApp();
    await request(app).get(`/api/v1/public/faqs?x=${'a'.repeat(1001)}`).expect(400);
  });

  it('paginates public events with a default of 12 and a maximum of 50',async()=>{
    const {app}=createTestApp();
    await Event.create(Array.from({length:14},(_,index)=>({slug:`event-${index}`,status:'Published',published:{title:`Event ${index}`,date:new Date(2026,0,index+1),gallery:[]}})));
    const first=await request(app).get('/api/v1/public/events').expect(200);
    expect(first.body.events).toHaveLength(12);
    expect(first.body).toMatchObject({page:1,limit:12,total:14});
    const second=await request(app).get('/api/v1/public/events?page=2').expect(200);
    expect(second.body.events).toHaveLength(2);
    await request(app).get('/api/v1/public/events?limit=51').expect(400);
  });

  it('queries only the homepage gallery photos it needs',async()=>{
    const {app}=createTestApp();
    const aggregation=vi.spyOn(Event,'aggregate');
    const response=await request(app).get('/api/v1/public/homepage').expect(200);
    const pipeline=aggregation.mock.calls[0][0];
    expect(pipeline).toEqual(expect.arrayContaining([
      expect.objectContaining({$match:{status:'Published','published.gallery.showOnHome':true}}),
      expect.objectContaining({$limit:8})
    ]));
    expect(response.body.gallery).toEqual([]);
    aggregation.mockRestore();
  });

  it('checks MongoDB readiness and reports unavailable state as 503',async()=>{
    const {app}=createTestApp();
    await request(app).get('/api/v1/health').expect(200).expect({status:'ok'});
    await request(app).get('/api/v1/health/ready').expect(200).expect({status:'ready'});
    const adminSpy=vi.spyOn(mongoose.connection.db,'admin').mockReturnValue({ping:vi.fn().mockRejectedValue(new Error('private database details'))});
    await request(app).get('/api/v1/health/ready').expect(503).expect({status:'not_ready'});
    adminSpy.mockRestore();
  });

  it('protects network diagnostics and reports the forwarded client IP and proxy configuration',async()=>{
    const {app}=createTestApp();
    await request(app).get('/api/v1/admin/diagnostics/network').expect(401);
    await createAdmin();
    const actor=await login(app);
    const response=await actor.agent.get('/api/v1/admin/diagnostics/network').set('x-forwarded-for','198.51.100.27').expect(200);
    expect(response.body).toEqual({ip:'198.51.100.27',ips:['198.51.100.27'],xForwardedFor:'198.51.100.27',trustProxyHops:1});
  });

  it('caps in-flight requests at 200 and concurrent uploads at two',()=>{
    const createResponse=()=>{
      const res=new EventEmitter();
      res.statusCode=200;
      res.status=function(status){this.statusCode=status;return this;};
      res.json=function(body){this.body=body;return this;};
      return res;
    };
    const inFlight=createInFlightLimit(200);
    const responses=Array.from({length:200},()=>createResponse());
    responses.forEach(res=>inFlight({},res,error=>expect(error).toBeUndefined()));
    let rejected;
    inFlight({},createResponse(),error=>{rejected=error;});
    expect(rejected.status).toBe(503);
    responses[0].emit('finish');
    inFlight({},createResponse(),error=>expect(error).toBeUndefined());

    const semaphore=createSemaphore(2);
    const uploads=[createResponse(),createResponse()];
    uploads.forEach(res=>semaphore({},res,error=>expect(error).toBeUndefined()));
    const blocked=createResponse();
    semaphore({},blocked,()=>{});
    expect(blocked.statusCode).toBe(503);
    uploads[0].emit('finish');
    const admitted=createResponse();
    semaphore({},admitted,error=>expect(error).toBeUndefined());
    expect(admitted.statusCode).toBe(200);
  });

  it('uses fixed production messages for malformed and conflicting requests',async()=>{
    const {app}=createTestApp({NODE_ENV:'production'});
    await request(app).post('/api/v1/public/leads').set(origin).set('Content-Type','application/json').send('{"broken":').expect(400).expect({error:'Invalid request'});

    const user=await createAdmin();
    const loginResponse=await request(app).post('/api/v1/admin/auth/login').set(origin).set('x-forwarded-proto','https').send({email:user.email,password:'correct-horse-battery'}).expect(200);
    const cookie=loginResponse.headers['set-cookie'][0].split(';')[0];
    await request(app).post('/api/v1/admin/users').set(origin).set('x-forwarded-proto','https').set('Cookie',cookie).set('x-csrf-token',loginResponse.body.csrfToken).send({name:'Duplicate',email:user.email,password:'another-secure-password'}).expect(409).expect({error:'Conflict'});
  });

  it('defaults proxy hops by environment and allows runtime without seed credentials',()=>{
    const shared={MONGODB_URI:'mongodb://localhost/test',SESSION_SECRET:'x'.repeat(32),PUBLIC_SITE_URL:'https://example.com'};
    const production=loadEnv({...shared,NODE_ENV:'production',TOTP_ENCRYPTION_KEY:Buffer.alloc(32).toString('base64'),TURNSTILE_SITE_KEY:'site-key',TURNSTILE_SECRET_KEY:'secret-key'});
    expect(production.TRUST_PROXY_HOPS).toBe(1);
    expect(production.FIRST_ADMIN_NAME).toBeUndefined();
    expect(production.FIRST_ADMIN_EMAIL).toBeUndefined();
    expect(production.FIRST_ADMIN_PASSWORD).toBeUndefined();
    expect(loadEnv({...shared,NODE_ENV:'development'}).TRUST_PROXY_HOPS).toBe(0);
  });
});
