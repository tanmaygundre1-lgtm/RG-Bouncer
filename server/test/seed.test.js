import {describe,it,expect} from 'vitest';
import {runSeed} from '../scripts/seed.js';
import {migrateKeywordContent} from '../scripts/migrate-keyword-content.js';
import {AdminUser,Page,HomeContent,Service,LandingPage,Event,EventCategory,TrainingModule,StaffProfile,Faq,SiteSettings} from '../src/models/index.js';
import {landingPages} from '../src/services/seedData.js';
const env={FIRST_ADMIN_NAME:'First Admin',FIRST_ADMIN_EMAIL:'first@example.com',FIRST_ADMIN_PASSWORD:'correct-horse-battery',MONGODB_URI:process.env.MONGODB_URI};
describe('seed script',()=>{
 it('requires bootstrap credentials when seeding',async()=>{await expect(runSeed({...env,FIRST_ADMIN_NAME:undefined,FIRST_ADMIN_EMAIL:undefined,FIRST_ADMIN_PASSWORD:undefined})).rejects.toThrow(/FIRST_ADMIN_NAME/);});
 it('is idempotent and never overwrites edited content',async()=>{
  await runSeed(env); await Page.updateOne({slug:'about'},{$set:{'published.heading':'Edited heading'}}); await runSeed(env);
  expect(await AdminUser.countDocuments()).toBe(1);expect(await Page.countDocuments()).toBe(9);expect(await Page.findOne({slug:'about'}).then(p=>p.published.heading)).toBe('Edited heading');expect(await HomeContent.countDocuments()).toBe(1);expect(await Service.countDocuments()).toBe(10);expect(await LandingPage.countDocuments()).toBe(3);expect(await LandingPage.countDocuments({status:'Draft',published:null})).toBe(3);expect(await EventCategory.countDocuments()).toBe(5);expect(await Faq.countDocuments()).toBe(4);expect(await SiteSettings.countDocuments()).toBe(1);expect(await Event.countDocuments()).toBe(0);expect(await TrainingModule.countDocuments()).toBe(0);expect(await StaffProfile.countDocuments()).toBe(0);
 });
 it('creates long, distinct landing copy with owner placeholders and migrates idempotently',async()=>{
  for(const page of landingPages){
    const text=[page.draft.title,page.draft.intro,...page.draft.sections.flatMap(section=>[section.heading,section.body])].join(' ').replace(/\[required:[^\]]+\]/gi,' ');
    expect(text.match(/\b[\w'-]+\b/g)?.length||0,page.slug).toBeGreaterThanOrEqual(400);
    expect(text).toMatch(/Warje|Maharashtra|Pune/);
    expect(text).toMatch(/event|booking|venue|enquiry/i);
  }
  const sentences=page=>[page.draft.title,page.draft.intro,...page.draft.sections.flatMap(section=>[section.heading,section.body])].join(' ').split(/(?<=[.!?])\s+/).map(value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()).filter(Boolean);
  for(let left=0;left<landingPages.length;left++)for(let right=left+1;right<landingPages.length;right++){
    const first=sentences(landingPages[left]),second=new Set(sentences(landingPages[right]));
    const shared=first.filter(sentence=>second.has(sentence)).length;
    expect(shared/Math.min(first.length,second.size),`${landingPages[left].slug} and ${landingPages[right].slug}`).toBeLessThanOrEqual(0.4);
  }
  await runSeed(env);
  await Page.updateOne({slug:'about'},{$set:{'published.psaraLicenceNumber':'Owner value'}});
  await Page.updateOne({slug:'get-a-quote'},{$set:{'published.heading':'Admin-edited quote heading'}});
  await migrateKeywordContent();await migrateKeywordContent();
  expect(await LandingPage.countDocuments()).toBe(3);
  expect((await Page.findOne({slug:'about'})).published.psaraLicenceNumber).toBe('Owner value');
  expect((await Page.findOne({slug:'get-a-quote'})).published.heading).toBe('Admin-edited quote heading');
 });
 it('backfills legacy About and quote records only where starter values are still present',async()=>{
  await Page.create({slug:'about',status:'Published',published:{heading:'About',paragraph:'About copy.'},draft:{heading:'About draft',paragraph:'Draft copy.'}});
  await Page.create({slug:'get-a-quote',status:'Published',published:{heading:'Get a quote',paragraph:'Share a few details about the security services you need.'},draft:{heading:'Get a quote',paragraph:'Share a few details about the security services you need.'}});
  const first=await migrateKeywordContent(),second=await migrateKeywordContent();
  expect(first).toEqual({servicesInserted:3,landingPagesInserted:3,aboutFieldsAdded:4,quoteFieldsUpdated:4});
  expect(second).toEqual({servicesInserted:0,landingPagesInserted:0,aboutFieldsAdded:0,quoteFieldsUpdated:0});
  const about=await Page.findOne({slug:'about'});expect(about.published.whyChoose).toEqual([]);expect(about.draft.psaraLicenceNumber).toBe('');
  const quote=await Page.findOne({slug:'get-a-quote'});expect(quote.published.heading).toBe('Get an affordable security quote in Pune');
  quote.published.heading='Owner-edited heading';quote.markModified('published');await quote.save();await migrateKeywordContent();
  expect((await Page.findOne({slug:'get-a-quote'})).published.heading).toBe('Owner-edited heading');
 });
});
