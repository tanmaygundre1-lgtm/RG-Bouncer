import { beforeEach,describe,it,expect,vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import session from 'express-session';
import { createApp } from '../src/app.js';
import { AdminUser,HomeContent,MediaAsset,Page,Service } from '../src/models/index.js';
import { homeContent,services } from '../src/services/seedData.js';
import { migrateServiceCardOptions } from '../scripts/migrate-service-card-options.js';
import { migrateHomePhotoStyle } from '../scripts/migrate-home-photo-style.js';

const env={NODE_ENV:'test',SESSION_SECRET:'test-secret-that-is-long-enough-for-validation',SESSION_MAX_AGE_MS:3600000,MONGODB_URI:process.env.MONGODB_URI,PUBLIC_SITE_URL:'http://localhost:5173'};
const origin={Origin:env.PUBLIC_SITE_URL};
const provider={destroy:vi.fn(async()=> 'ok')};
const app=createApp({env,store:new session.MemoryStore(),mediaProvider:provider});
async function admin(){return AdminUser.create({name:'Admin',email:'admin@example.com',passwordHash:await bcrypt.hash('correct-horse-battery',4)});}
async function actor(){const user=await admin(),agent=request.agent(app),response=await agent.post('/api/v1/admin/auth/login').set(origin).send({email:user.email,password:'correct-horse-battery'}).expect(200);return {agent,csrf:response.body.csrfToken};}
beforeEach(()=>provider.destroy.mockClear());

describe('service card options',()=>{
 it('publishes icon cards without a photo and rejects photo cards without a cover',async()=>{
  const account=await actor();
  const icon=await account.agent.post('/api/v1/admin/services').set('x-csrf-token',account.csrf).send({slug:'icon-service',draft:{title:'Icon service',shortDescription:'Short',description:'Description',cardStyle:'icon',iconMediaId:null,coverImage:null}}).expect(201);
  await account.agent.post(`/api/v1/admin/services/${icon.body._id}/publish`).set('x-csrf-token',account.csrf).expect(200);
  const photo=await account.agent.post('/api/v1/admin/services').set('x-csrf-token',account.csrf).send({slug:'photo-service',draft:{title:'Photo service',shortDescription:'Short',description:'Description',cardStyle:'photo',iconMediaId:null,coverImage:null}}).expect(201);
  await account.agent.post(`/api/v1/admin/services/${photo.body._id}/publish`).set('x-csrf-token',account.csrf).expect(422);
 });
 it('blocks deleting a media asset referenced by a service icon',async()=>{
  const account=await actor(),asset=await MediaAsset.create({url:'https://cdn.example.test/icon.png',publicId:'service-icons/icon',name:'icon.png',folder:'Services',size:100,type:'image/png'});
  await Service.create({slug:'uses-icon',status:'Published',published:{title:'Uses icon',shortDescription:'Short',description:'Description',cardStyle:'icon',iconMediaId:asset._id,coverImage:null}});
  const result=await account.agent.delete(`/api/v1/admin/media/${asset.id}`).set('x-csrf-token',account.csrf).expect(409);
  expect(result.body.details.usedIn.some(item=>item.fields.some(field=>field.includes('iconMediaId')))).toBe(true);expect(provider.destroy).not.toHaveBeenCalled();
 });
 it('returns card options and resolved icon and cover images from the public service API',async()=>{
  const icon=await MediaAsset.create({url:'https://cdn.example.test/icon.png',publicId:'service-icons/public-icon',name:'icon.png',folder:'Services',size:100,type:'image/png',altText:'Service icon'});
  const cover=await MediaAsset.create({url:'https://cdn.example.test/cover.webp',publicId:'service-covers/public-cover',name:'cover.webp',folder:'Services',size:200,type:'image/webp',altText:'Service photo'});
  await Service.create({slug:'public-card',status:'Published',published:{title:'Public card',shortDescription:'Short',description:'Description',cardStyle:'photo',iconMediaId:icon._id,coverImage:cover._id}});
  const result=await request(app).get('/api/v1/public/services/public-card').expect(200);expect(result.body.content.cardStyle).toBe('photo');expect(result.body.content.iconMediaId).toMatchObject({url:icon.url,altText:'Service icon'});expect(result.body.content.coverImage).toMatchObject({url:cover.url,altText:'Service photo'});
 });
 it('returns seven services to the services/quote source and caps homepage services at six',async()=>{
  await Service.insertMany(services.map((record,index)=>({...record,order:index,firstPublishedAt:new Date()})));
  await HomeContent.create({key:'home',status:'Published',published:{hero:{headline:'Services'}}});await Page.create({slug:'home',status:'Published',published:{},seo:{}});
  const list=await request(app).get('/api/v1/public/services').expect(200);expect(list.body).toHaveLength(7);expect(list.body.at(-1).slug).toBe('security-equipment');expect(list.body.at(-1).content.cardStyle).toBe('icon');
  const homepage=await request(app).get('/api/v1/public/homepage').expect(200);expect(homepage.body.services).toHaveLength(6);expect(homepage.body.services.some(item=>item.slug==='security-equipment')).toBe(false);
 });
 it('serves a published service at its direct URL and returns a not-found page for an unknown slug',async()=>{
  await Service.create({slug:'direct-service',status:'Published',published:{title:'Direct service',shortDescription:'Short',description:'Details'}});
  const app=createApp({env:{...env,NODE_ENV:'production'},store:new session.MemoryStore(),documentHtml:'<!doctype html><html><head><title></title></head><body><div id="root"></div></body></html>'});
  const direct=await request(app).get('/services/direct-service').expect(200);expect(direct.text).toContain('<div id="root"></div>');expect(direct.text).toContain('Direct service');
  await request(app).get('/api/v1/public/services/direct-service').expect(200).expect(response=>expect(response.body.slug).toBe('direct-service'));
  await request(app).get('/services/not-published').expect(404);
 });
 it('keeps new homepage hero and media edits in the draft until publish',async()=>{
  const account=await actor();const published=structuredClone(homeContent.published);
  await HomeContent.create({...homeContent,published});
  const model=await MediaAsset.create({url:'https://cdn.example.test/model.glb',publicId:'models/home.glb',name:'home.glb',folder:'models',size:100,type:'model/gltf-binary',resourceType:'raw'});
  const background=await MediaAsset.create({url:'https://cdn.example.test/background.jpg',publicId:'images/background',name:'background.jpg',folder:'images',size:100,type:'image/jpeg'});
  const video=await MediaAsset.create({url:'https://cdn.example.test/film.mp4',publicId:'videos/film',name:'film.mp4',folder:'videos',size:100,type:'video/mp4',resourceType:'video'});
  const draft={...published,hero:{...published.hero,modelMediaId:model._id,backgroundMediaId:background._id,details:'Expanded hero details'},media:{type:'video',mediaId:video._id,videoUrl:'',heading:'Film',description:'A video'}};
  await account.agent.put('/api/v1/admin/homepage').set('x-csrf-token',account.csrf).send({draft}).expect(200);
  const before=await request(app).get('/api/v1/public/homepage').expect(200);expect(before.body.content.hero.modelMediaId).toBeNull();expect(before.body.content.hero.details).not.toBe('Expanded hero details');expect(before.body.content.media.type).toBe('image');
  await account.agent.post('/api/v1/admin/homepage/publish').set('x-csrf-token',account.csrf).expect(200);
  const after=await request(app).get('/api/v1/public/homepage').expect(200);expect(after.body.content.hero.modelMediaId).toMatchObject({url:model.url,type:model.type});expect(after.body.content.hero.backgroundMediaId.url).toBe(background.url);expect(after.body.content.media).toMatchObject({type:'video',mediaId:{url:video.url,type:video.type}});
 });
 it('requires supported published homepage media and a correctly typed 3D model reference',async()=>{
  const account=await actor();await HomeContent.create({...homeContent,published:structuredClone(homeContent.published)});
  const draft={...homeContent.published,media:{type:'video',mediaId:null,videoUrl:'http://untrusted.example.test/video.mp4',heading:'Film',description:''}};
  await account.agent.put('/api/v1/admin/homepage').set('x-csrf-token',account.csrf).send({draft}).expect(200);
  const rejected=await account.agent.post('/api/v1/admin/homepage/publish').set('x-csrf-token',account.csrf).expect(422);expect(rejected.body.details.fields).toContain('media.videoUrl');
 });
 it('migrates legacy service content idempotently and preserves existing edits',async()=>{
  await Service.create({slug:'legacy-service',status:'Published',published:{title:'Existing title',coverImage:'65a000000000000000000001'}});
  const first=await migrateServiceCardOptions();expect(first.updated).toBe(1);expect(first.inserted).toBe(true);
  const legacy=await Service.findOne({slug:'legacy-service'}).lean();expect(legacy.published.cardStyle).toBe('icon');expect(legacy.published.iconMediaId).toBeNull();expect(legacy.published.coverImage).toBe('65a000000000000000000001');
  const seventh=await Service.findOne({slug:'security-equipment'}).lean();expect(seventh.status).toBe('Published');expect(seventh.order).toBe(7);expect(seventh.published.title).toBe('Security Equipment');
  const second=await migrateServiceCardOptions();expect(second.inserted).toBe(false);expect(await Service.countDocuments({slug:'security-equipment'})).toBe(1);
 });
 it('does not overwrite an already existing seventh-service record',async()=>{
  await Service.create({slug:'security-equipment',status:'Draft',draft:{title:'Client edit',cardStyle:'photo',iconMediaId:null,coverImage:'65a000000000000000000002'}});
  const result=await migrateServiceCardOptions();expect(result.inserted).toBe(false);const saved=await Service.findOne({slug:'security-equipment'}).lean();expect(saved.status).toBe('Draft');expect(saved.draft.title).toBe('Client edit');
 });
 it('defaults existing homepage hero photo styles to framed without overwriting edits',async()=>{
  await HomeContent.create({key:'home',status:'Published',published:{hero:{headline:'Home'}}});
  expect((await migrateHomePhotoStyle()).updated).toBe(true);let home=await HomeContent.findOne({key:'home'}).lean();expect(home.published.hero.photoStyle).toBe('framed');
  home.published.hero.photoStyle='cutout';await HomeContent.updateOne({key:'home'},{$set:{'published.hero.photoStyle':'cutout'}});expect((await migrateHomePhotoStyle()).updated).toBe(false);expect((await HomeContent.findOne({key:'home'}).lean()).published.hero.photoStyle).toBe('cutout');
 });
});
