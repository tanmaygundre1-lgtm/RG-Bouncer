import { beforeEach,describe,it,expect,vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import { createApp } from '../src/app.js';
import { AdminUser,AuditLog,Event,EventCategory,Faq,HomeContent,MediaAsset,Page,Service,SiteSettings } from '../src/models/index.js';
import { homeContent } from '../src/services/seedData.js';

const env={NODE_ENV:'test',SESSION_SECRET:'test-secret-that-is-long-enough-for-validation',SESSION_MAX_AGE_MS:3600000,MONGODB_URI:process.env.MONGODB_URI,PUBLIC_SITE_URL:'http://localhost:5173'};
const origin={Origin:env.PUBLIC_SITE_URL};
const provider={upload:vi.fn(async({mime,buffer,folder,filename,resourceType})=>({url:`https://cdn.example.test/${folder}/${filename}`,publicId:resourceType==='raw'?`${folder}/${filename}`:`rg-test/${filename}`,size:buffer.length,type:mime,folder})),destroy:vi.fn(async()=> 'ok')};
const app=createApp({env,mediaProvider:provider,rateLimitOptions:{limiterClass:RateLimiterMemory}});
const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
async function createAdmin(email='admin@example.com') {return AdminUser.create({name:'Admin',email,passwordHash:await bcrypt.hash('correct-horse-battery',4),active:true});}
async function login(user,password='correct-horse-battery'){const agent=request.agent(app);const response=await agent.post('/api/v1/admin/auth/login').set(origin).send({email:user.email,password}).expect(200);return {agent,csrf:response.body.csrfToken,user};}
const send=(actor,method,path,body)=>{let call=actor.agent[method](path).set('x-csrf-token',actor.csrf);if(body!==undefined)call=call.send(body);return call;};
const content={title:'Event Security',shortDescription:'A short description.',description:'A service description.'};

beforeEach(()=>{provider.upload.mockClear();provider.destroy.mockClear();});

describe('Phase 2 protected APIs',()=>{
  it('returns 401 for protected dashboard, content, media, settings, users, and unknown admin routes',async()=>{
    const checks=[['get','/api/v1/admin/auth/me'],['post','/api/v1/admin/auth/logout'],['get','/api/v1/admin/dashboard'],['get','/api/v1/admin/audit-logs'],['get','/api/v1/admin/settings'],['put','/api/v1/admin/settings'],['get','/api/v1/admin/seo'],['put','/api/v1/admin/seo/defaults'],['put','/api/v1/admin/seo/pages/about'],['get','/api/v1/admin/users'],['post','/api/v1/admin/users'],['patch','/api/v1/admin/users/000000000000000000000000'],['post','/api/v1/admin/users/000000000000000000000000/reset-password'],['get','/api/v1/admin/homepage'],['put','/api/v1/admin/homepage'],['post','/api/v1/admin/homepage/publish'],['post','/api/v1/admin/homepage/discard'],['get','/api/v1/admin/homepage/preview'],['get','/api/v1/admin/pages'],['get','/api/v1/admin/pages/about'],['put','/api/v1/admin/pages/about'],['post','/api/v1/admin/pages/about/publish'],['post','/api/v1/admin/pages/about/discard'],['get','/api/v1/admin/pages/about/preview'],['post','/api/v1/admin/pages'],['delete','/api/v1/admin/pages/about'],['get','/api/v1/admin/training/page'],['put','/api/v1/admin/team/page'],['get','/api/v1/admin/services'],['post','/api/v1/admin/services'],['patch','/api/v1/admin/services/reorder'],['get','/api/v1/admin/services/000000000000000000000000'],['put','/api/v1/admin/services/000000000000000000000000'],['post','/api/v1/admin/services/000000000000000000000000/publish'],['post','/api/v1/admin/services/000000000000000000000000/discard'],['post','/api/v1/admin/services/000000000000000000000000/archive'],['get','/api/v1/admin/services/000000000000000000000000/preview'],['delete','/api/v1/admin/services/000000000000000000000000'],['get','/api/v1/admin/events/categories'],['post','/api/v1/admin/events/categories'],['patch','/api/v1/admin/events/categories/reorder'],['patch','/api/v1/admin/events/categories/000000000000000000000000'],['delete','/api/v1/admin/events/categories/000000000000000000000000'],['get','/api/v1/admin/media'],['post','/api/v1/admin/media'],['patch','/api/v1/admin/media/000000000000000000000000'],['delete','/api/v1/admin/media/000000000000000000000000'],['get','/api/v1/admin/unknown-route']];
    for(const [method,path] of checks)await request(app)[method](path).expect(401);
  });

  it('saves complete drafts, keeps live content public, publishes and discards correctly',async()=>{
    const actor=await login(await createAdmin());
    await actor.agent.post('/api/v1/admin/services').send({slug:'without-csrf',draft:content}).expect(403);
    const created=await send(actor,'post','/api/v1/admin/services',{slug:'event-security',order:0,draft:content}).expect(201);
    expect(created.body.status).toBe('Draft');expect(created.body.published).toBeNull();expect(created.body.hasUnpublishedChanges).toBe(false);
    const incomplete=await send(actor,'post','/api/v1/admin/services',{slug:'incomplete-service',draft:{title:'Incomplete'}}).expect(201);await send(actor,'post',`/api/v1/admin/services/${incomplete.body._id}/publish`).expect(422);
    await request(app).get('/api/v1/public/services').expect(200).expect(r=>expect(r.body).toHaveLength(0));
    await send(actor,'get',`/api/v1/admin/services/${created.body._id}/preview`).expect(200).expect(r=>expect(r.body.content.title).toBe(content.title));
    await send(actor,'post',`/api/v1/admin/services/${created.body._id}/publish`).expect(200);
    const edited={...content,title:'Unpublished service title'};
    const updated=await send(actor,'put',`/api/v1/admin/services/${created.body._id}`,{draft:edited}).expect(200);
    expect(updated.body.status).toBe('Published');expect(updated.body.hasUnpublishedChanges).toBe(true);
    await request(app).get('/api/v1/public/services').expect(200).expect(r=>expect(r.body[0].content.title).toBe(content.title));
    const discarded=await send(actor,'post',`/api/v1/admin/services/${created.body._id}/discard`).expect(200);
    expect(discarded.body.draft).toBeNull();expect(discarded.body.hasUnpublishedChanges).toBe(false);
    const audit=await AuditLog.find({targetType:'Service'}).lean();expect(JSON.stringify(audit)).not.toContain('Unpublished service title');
  });

  it('locks a slug after first publish, archives published services, restores archived content on republish, and only deletes never-published services',async()=>{
    const actor=await login(await createAdmin());const draft=await send(actor,'post','/api/v1/admin/services',{slug:'guard-service',draft:content}).expect(201);
    const editable=await send(actor,'post','/api/v1/admin/services',{slug:'editable-before-publish',draft:content}).expect(201);await send(actor,'put',`/api/v1/admin/services/${editable.body._id}`,{slug:'changed-before-publish',draft:content}).expect(200);await send(actor,'post',`/api/v1/admin/services/${editable.body._id}/publish`).expect(200);
    await send(actor,'post',`/api/v1/admin/services/${draft.body._id}/publish`).expect(200);
    await send(actor,'put',`/api/v1/admin/services/${draft.body._id}`,{slug:'renamed-service',draft:content}).expect(409);
    await send(actor,'delete',`/api/v1/admin/services/${draft.body._id}`).expect(409);
    await send(actor,'post',`/api/v1/admin/services/${draft.body._id}/archive`).expect(200);
    const restored=await send(actor,'post',`/api/v1/admin/services/${draft.body._id}/publish`).expect(200);expect(restored.body.status).toBe('Published');
    const unused=await send(actor,'post','/api/v1/admin/services',{slug:'never-published',draft:content}).expect(201);
    await send(actor,'delete',`/api/v1/admin/services/${unused.body._id}`).expect(200);
  });

  it('keeps fixed pages and homepage always published and saves page SEO separately from drafts',async()=>{
    const actor=await login(await createAdmin());await Page.create({slug:'about',status:'Published',published:{heading:'About',paragraph:'Starting text.'},seo:{title:'Starting SEO'},firstPublishedAt:new Date()});
    await send(actor,'post','/api/v1/admin/pages',{slug:'new-page',draft:{heading:'No'}}).expect(405);
    await send(actor,'delete','/api/v1/admin/pages/about').expect(405);
    await send(actor,'post','/api/v1/admin/pages/about/archive').expect(405);
    await send(actor,'put','/api/v1/admin/pages/about',{status:'Archived',draft:{heading:'About',paragraph:'New text.'}}).expect(400);
    await send(actor,'put','/api/v1/admin/seo/pages/about',{title:'Live SEO title'}).expect(200);
    await send(actor,'put','/api/v1/admin/pages/about',{draft:{heading:'About',paragraph:'New text.'}}).expect(200);
    const published=await send(actor,'post','/api/v1/admin/pages/about/publish').expect(200);expect(published.body.status).toBe('Published');expect(published.body.seo.title).toBe('Live SEO title');
    await send(actor,'put','/api/v1/admin/homepage',{draft:{hero:{headline:'New'}} ,status:'Archived'}).expect(400);
    await HomeContent.create({key:'home',status:'Published',draft:null,published:homeContent.published});
    const homepageDraft=structuredClone(homeContent.published);homepageDraft.hero.headline='Updated homepage';
    const savedHomepage=await send(actor,'put','/api/v1/admin/homepage',{draft:homepageDraft}).expect(200);
    expect(savedHomepage.body.key).toBe('home');expect(savedHomepage.body.draft.hero.headline).toBe('Updated homepage');
    const homepage=await send(actor,'post','/api/v1/admin/homepage/publish').expect(200);
    expect(homepage.body.key).toBe('home');expect(homepage.body.published.hero.headline).toBe('Updated homepage');expect(homepage.body.draft).toBeNull();
    const discardedDraft=structuredClone(homeContent.published);discardedDraft.hero.headline='Discard this edit';
    await send(actor,'put','/api/v1/admin/homepage',{draft:discardedDraft}).expect(200);
    const discardedHomepage=await send(actor,'post','/api/v1/admin/homepage/discard').expect(200);
    expect(discardedHomepage.body.key).toBe('home');expect(discardedHomepage.body.draft).toBeNull();
    await send(actor,'post','/api/v1/admin/homepage').expect(405);await send(actor,'delete','/api/v1/admin/homepage').expect(405);
    await request(app).get('/api/v1/public/pages/about').expect(200).expect(r=>expect(r.body.content.paragraph).toBe('New text.'));
  });

  it('protects categories referenced by an event draft',async()=>{
    const actor=await login(await createAdmin());const category=await send(actor,'post','/api/v1/admin/events/categories',{name:'Community Event'}).expect(201);
    const event=await send(actor,'post','/api/v1/admin/events',{slug:'draft-event',draft:{title:'Draft event',city:'Pune',description:'Draft details',categoryId:category.body._id,serviceIds:[],gallery:[]}}).expect(201);
    const removed=await send(actor,'delete',`/api/v1/admin/events/categories/${category.body._id}`).expect(409);
    expect(removed.body.details.usedBy[0].id).toBe(event.body._id);
    const renamed=await send(actor,'patch',`/api/v1/admin/events/categories/${category.body._id}`,{name:'Renamed event type'}).expect(200);expect(renamed.body.name).toBe('Renamed event type');
    await Event.create({slug:'archived-event',status:'Archived',firstPublishedAt:new Date(),published:{title:'Archived event',city:'Pune',description:'Past content',categoryId:category.body._id,serviceIds:[],gallery:[]}});
    await send(actor,'delete',`/api/v1/admin/events/categories/${category.body._id}`).expect(409);
  });

  it('prevents self-deactivation, races between deactivations, and invalidates the deactivated admin session',async()=>{
    const first=await login(await createAdmin());const self=await send(first,'patch',`/api/v1/admin/users/${first.user.id}`,{active:false}).expect(409);
    expect(self.body.error).toMatch(/own account/i);
    const secondCreated=await send(first,'post','/api/v1/admin/users',{name:'Second Admin',email:'second@example.com',password:'another-long-password'}).expect(201);
    const secondUser=await AdminUser.findById(secondCreated.body.id);const second=await login(secondUser,'another-long-password');
    const results=await Promise.all([
      send(first,'patch',`/api/v1/admin/users/${secondUser.id}`,{active:false}),
      send(second,'patch',`/api/v1/admin/users/${first.user.id}`,{active:false})
    ]);
    expect(results.every(r=>[200,401,409].includes(r.status))).toBe(true);
    expect(await AdminUser.countDocuments({active:true})).toBe(1);
    const deactivated=await AdminUser.findOne({active:false}).select('+sessionIds');expect(deactivated.sessionIds).toHaveLength(0);
    await second.agent.get('/api/v1/admin/dashboard').then(response=>expect([200,401].includes(response.status)).toBe(true));
  });

  it('updates settings and default SEO live, and resets a user password while revoking that user session',async()=>{
    const actor=await login(await createAdmin());
    const updated=await send(actor,'put','/api/v1/admin/settings',{phone1:'+91 99999 11111',address:'Warje'}).expect(200);expect(updated.body.phone1).toBe('+91 99999 11111');expect(updated.body.address).toBe('Warje');
    const seo=await send(actor,'put','/api/v1/admin/seo/defaults',{title:'Default title',description:'Description'});expect(seo.status,JSON.stringify(seo.body)).toBe(200);
    const other=await send(actor,'post','/api/v1/admin/users',{name:'Second Admin',email:'reset@example.com',password:'initial-long-password'}).expect(201);const otherUser=await AdminUser.findById(other.body.id);const otherActor=await login(otherUser,'initial-long-password');
    await send(actor,'post',`/api/v1/admin/users/${other.body.id}/reset-password`,{password:'replacement-long-password'}).expect(204);
    expect(await otherUser.constructor.findById(other.body.id).select('+sessionIds').then(u=>u.sessionIds)).toHaveLength(0);
    await otherActor.agent.get('/api/v1/admin/dashboard').expect(401);
    const logs=await send(actor,'get','/api/v1/admin/audit-logs?search=never-log-this-query').expect(200);expect(JSON.stringify(logs.body)).not.toContain('never-log-this-query');
  });

  it('deletes media only when unused, and calls Cloudinary before removing its Mongo record',async()=>{
    const actor=await login(await createAdmin());const asset=await MediaAsset.create({url:'https://cdn.example.test/a.png',publicId:'rg-test/a',name:'a.png',folder:'test',size:png.length,type:'image/png',altText:'Test'});
    await Service.create({slug:'uses-media',status:'Archived',draft:{coverImage:asset._id},published:{coverImage:asset._id},firstPublishedAt:new Date()});
    await SiteSettings.updateOne({key:'main'},{$setOnInsert:{key:'main'},$set:{logoMediaId:asset._id}},{upsert:true});
    await Page.create({slug:'privacy',status:'Published',published:{heading:'Privacy',paragraph:'Text'},seo:{shareImage:asset._id},firstPublishedAt:new Date()});
    const blocked=await send(actor,'delete',`/api/v1/admin/media/${asset.id}`).expect(409);
    expect(blocked.body.details.usedIn.map(item=>item.collection)).toEqual(expect.arrayContaining(['services','siteSettings','pages']));expect(provider.destroy).not.toHaveBeenCalled();
    await Service.updateOne({slug:'uses-media'},{$set:{draft:{coverImage:null},published:{coverImage:null}}});await SiteSettings.updateOne({key:'main'},{$set:{logoMediaId:null}});await Page.updateOne({slug:'privacy'},{$set:{'seo.shareImage':null}});
    provider.destroy.mockImplementationOnce(async()=>{expect(await MediaAsset.findById(asset.id)).not.toBeNull();return 'ok';});
    await send(actor,'delete',`/api/v1/admin/media/${asset.id}`).expect(200);
    expect(provider.destroy).toHaveBeenCalledWith('rg-test/a');expect(await MediaAsset.findById(asset.id)).toBeNull();
    const failedAsset=await MediaAsset.create({url:'https://cdn.example.test/f.png',publicId:'rg-test/f',name:'f.png',folder:'test',size:png.length,type:'image/png'});
    provider.destroy.mockRejectedValueOnce(Object.assign(new Error('Cloudinary unavailable'),{status:502}));
    await send(actor,'delete',`/api/v1/admin/media/${failedAsset.id}`).expect(502);expect(await MediaAsset.findById(failedAsset.id)).not.toBeNull();
  });

  it('rejects forged image signatures and uploads only bounded, safely named files',async()=>{
    const actor=await login(await createAdmin());
    await actor.agent.post('/api/v1/admin/media').set('x-csrf-token',actor.csrf).attach('file',Buffer.from('not an image'),{filename:'../../unsafe.jpg',contentType:'image/jpeg'}).expect(415);
    expect(provider.upload).not.toHaveBeenCalled();
    const uploaded=await actor.agent.post('/api/v1/admin/media').set('x-csrf-token',actor.csrf).field('folder','Events/2026').attach('file',png,{filename:'../../unsafe.png',contentType:'image/png'}).expect(201);
    expect(uploaded.body.name).toMatch(/^image-[\da-f-]+\.png$/i);expect(uploaded.body.folder).toBe('events/2026');expect(provider.upload.mock.calls[0][0].filename).toMatch(/^image-[\da-f-]+\.png$/i);
    await actor.agent.post('/api/v1/admin/media').set('x-csrf-token',actor.csrf).attach('file',Buffer.concat([png,Buffer.alloc(5*1024*1024+1-png.length)]),{filename:'large.png',contentType:'image/png'}).expect(413);
  });

  it('uploads validated GLB and self-contained glTF assets to raw storage',async()=>{
    const actor=await login(await createAdmin());
    const glbJson=Buffer.from(JSON.stringify({asset:{version:'2.0'}}));
    const glbJsonLength=Math.ceil(glbJson.length/4)*4;
    const glb=Buffer.alloc(20+glbJsonLength);
    glb.write('glTF',0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(glbJsonLength,12);glb.writeUInt32LE(0x4e4f534a,16);glb.fill(0x20,20);glbJson.copy(glb,20);
    const uploadedGlb=await actor.agent.post('/api/v1/admin/media').set('x-csrf-token',actor.csrf).attach('file',glb,{filename:'guard.glb',contentType:'model/gltf-binary'}).expect(201);
    expect(uploadedGlb.body.type).toBe('model/gltf-binary');expect(uploadedGlb.body.resourceType).toBe('raw');

    const gltf=Buffer.from(JSON.stringify({asset:{version:'2.0'},buffers:[{uri:'scene.bin',byteLength:4}]}));
    const uploadedGltf=await actor.agent.post('/api/v1/admin/media').set('x-csrf-token',actor.csrf).field('resourcePath','scene.bin').attach('file',gltf,{filename:'scene.gltf',contentType:'model/gltf+json'}).attach('resource',Buffer.from([1,2,3,4]),{filename:'scene.bin',contentType:'application/octet-stream'}).expect(201);
    expect(uploadedGltf.body.type).toBe('model/gltf+json');expect(uploadedGltf.body.dependencies).toHaveLength(1);
    expect(provider.upload.mock.calls.at(-1)[0].resourceType).toBe('raw');
    expect(provider.upload.mock.calls.at(-1)[0].buffer.toString()).toContain('https://cdn.example.test/');
    await actor.agent.post('/api/v1/admin/media').set('x-csrf-token',actor.csrf).attach('file',Buffer.from('not gltf'),{filename:'invalid.gltf',contentType:'model/gltf+json'}).expect(415);
  });

  it('uploads MP4 video assets and removes their Cloudinary resource type',async()=>{
    const actor=await login(await createAdmin());
    const mp4=Buffer.alloc(16);mp4.write('....ftypisom',0,'ascii');
    const uploaded=await actor.agent.post('/api/v1/admin/media').set('x-csrf-token',actor.csrf).attach('file',mp4,{filename:'intro.mp4',contentType:'video/mp4'}).expect(201);
    expect(uploaded.body.type).toBe('video/mp4');expect(uploaded.body.resourceType).toBe('video');
    await actor.agent.delete(`/api/v1/admin/media/${uploaded.body._id}`).set('x-csrf-token',actor.csrf).expect(200);
    expect(provider.destroy).toHaveBeenCalledWith(uploaded.body.publicId,'video');
  });

  it('serves only published content, sorts and caps homepage services and gallery, resolves media, and limits event categories',async()=>{
    const catA=await EventCategory.create({name:'Wedding',slug:'wedding',order:0});const catB=await EventCategory.create({name:'Corporate',slug:'corporate',order:1});const catC=await EventCategory.create({name:'Concert',slug:'concert',order:2});const catDraft=await EventCategory.create({name:'Draft Only',slug:'draft-only',order:3});
    const imgA=await MediaAsset.create({url:'https://cdn.example.test/a.jpg',publicId:'a',name:'A',folder:'test',size:12,type:'image/jpeg',altText:'Approved image A'});const imgB=await MediaAsset.create({url:'https://cdn.example.test/b.jpg',publicId:'b',name:'B',folder:'test',size:12,type:'image/jpeg',altText:'Approved image B'});
    await HomeContent.create({key:'home',status:'Published',published:{hero:{headline:'Home copy',photo:imgA._id},about:{heading:'About'}}});await Page.create({slug:'home',status:'Published',published:{},seo:{title:'Home SEO'}});
    for(let i=0;i<7;i++){const service=await Service.create({slug:`service-${i}`,order:i<2?0:i-1,status:i===6?'Draft':'Published',draft:i===6?{title:'Draft service'}:null,published:i===6?null:{title:`Service ${i}`,shortDescription:'Short',description:'Long',coverImage:imgA._id}});if(i<2)await Service.collection.updateOne({_id:service._id},{$set:{createdAt:new Date(1000+i)}});}
    await Faq.create({slug:'faq-live',order:0,status:'Published',published:{question:'Live question',answer:'Live answer'}});await Faq.create({slug:'faq-draft',order:1,status:'Draft',draft:{question:'Private question',answer:'Private answer'}});
    const makeEvent=(slug,categoryId,date,mediaId,count,status='Published')=>Event.create({slug,order:0,status,firstPublishedAt:status==='Published'?new Date():null,draft:status==='Draft'?{title:'Draft event',city:'Pune',description:'Draft',categoryId}:null,published:status==='Published'?{title:slug,city:'Pune',date,description:'Description',categoryId,serviceIds:[],gallery:Array.from({length:count},(_,i)=>({mediaId,caption:`Photo ${i}`,order:i,showOnHome:true}))}:null});
    await makeEvent('old-wedding',catA._id,new Date('2025-01-01'),imgA._id,5);await makeEvent('new-corporate',catB._id,new Date('2026-01-01'),imgB._id,5);await makeEvent('old-concert',catC._id,new Date('2024-01-01'),imgA._id,1);await makeEvent('draft-only',catDraft._id,new Date(),imgA._id,0,'Draft');
    const homepage=await request(app).get('/api/v1/public/homepage').expect(200);expect(homepage.body.services).toHaveLength(6);expect(homepage.body.services[0].content.title).toBe('Service 0');expect(homepage.body.services[1].content.title).toBe('Service 1');expect(homepage.body.gallery).toHaveLength(8);expect(homepage.body.gallery[0].eventSlug).toBe('new-corporate');expect(homepage.body.gallery[0].mediaId).toMatchObject({url:imgB.url,altText:'Approved image B'});expect(homepage.body.galleryCategories.map(x=>x.slug)).toEqual(['corporate','wedding']);expect(homepage.body.faqs).toHaveLength(1);expect(JSON.stringify(homepage.body)).not.toContain('draft');expect(JSON.stringify(homepage.body)).not.toContain('Private question');
    const events=await request(app).get('/api/v1/public/events').expect(200);expect(events.body.events).toHaveLength(3);expect(events.body.categories.map(x=>x.slug)).toEqual(expect.arrayContaining(['wedding','corporate','concert']));expect(events.body.categories.map(x=>x.slug)).not.toContain('draft-only');expect(JSON.stringify(events.body)).not.toContain('draft-only');
    const settings=await SiteSettings.create({key:'main',enquiryAlertEmail:'private-alert@example.test',email:'public@example.test',logoMediaId:imgA._id});const publicSettings=await request(app).get('/api/v1/public/settings').expect(200);expect(publicSettings.body.enquiryAlertEmail).toBeUndefined();expect(publicSettings.body.logoMediaId).toMatchObject({url:imgA.url,altText:imgA.altText});expect(settings.enquiryAlertEmail).toBe('private-alert@example.test');
  });
});
