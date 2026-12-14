import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import bcrypt from 'bcrypt';
import { loadEnv } from '../src/config/env.js';
import { AdminUser, HomeContent, Page, Service, LandingPage, EventCategory, Faq, SiteSettings, Counter } from '../src/models/index.js';
import { pages,homeContent,services,keywordServices,landingPages,categories,faqs } from '../src/services/seedData.js';
export async function runSeed(env=loadEnv()) {
  if(!env.FIRST_ADMIN_NAME||!env.FIRST_ADMIN_EMAIL||!env.FIRST_ADMIN_PASSWORD)throw new Error('FIRST_ADMIN_NAME, FIRST_ADMIN_EMAIL and FIRST_ADMIN_PASSWORD are required to seed the first admin');
  const passwordHash=await bcrypt.hash(env.FIRST_ADMIN_PASSWORD,12);
  await AdminUser.updateOne({email:env.FIRST_ADMIN_EMAIL.toLowerCase()},{ $setOnInsert:{name:env.FIRST_ADMIN_NAME,email:env.FIRST_ADMIN_EMAIL.toLowerCase(),passwordHash,active:true}},{upsert:true});
  for(const data of pages) await Page.updateOne({slug:data.slug},{$setOnInsert:{...data,firstPublishedAt:new Date()}},{upsert:true});
  await HomeContent.updateOne({key:'home'},{$setOnInsert:{...homeContent,firstPublishedAt:new Date()}},{upsert:true});
  for(const data of [...services,...keywordServices]) await Service.updateOne({slug:data.slug},{$setOnInsert:{...data,firstPublishedAt:data.status==='Published'?new Date():null}},{upsert:true});
  const [serviceDocs,faqDocs]=await Promise.all([
    Service.find({slug:{$in:['bouncer-services','event-security','door-security','crowd-control','corporate-security','security-guard-services']}}).select('_id slug').lean(),
    Faq.find({slug:{$in:['booking-notice','female-personnel','background-checks','areas-served']}}).select('_id slug').lean()
  ]);
  const serviceIds=new Map(serviceDocs.map(item=>[item.slug,item._id]));
  const faqIds=faqDocs.map(item=>item._id);
  for(const data of landingPages){
    const relatedSlugs=data.slug==='bouncer-services-in-warje-pune'?['bouncer-services','event-security','door-security']:data.slug==='bouncer-services-in-pune'?['bouncer-services','event-security','door-security','crowd-control']:['corporate-security','security-guard-services','event-security'];
    const draft={...data.draft,serviceIds:relatedSlugs.map(slug=>serviceIds.get(slug)).filter(Boolean),faqIds};
    await LandingPage.updateOne({slug:data.slug},{$setOnInsert:{...data,draft,firstPublishedAt:null}},{upsert:true});
  }
  for(const data of categories) await EventCategory.updateOne({slug:data.slug},{$setOnInsert:data},{upsert:true});
  for(const data of faqs) await Faq.updateOne({slug:data.slug},{$setOnInsert:data},{upsert:true});
  await SiteSettings.updateOne({key:'main'},{$setOnInsert:{key:'main',businessName:'R.G. Bouncer & Bodyguard',address:'Warje, Pune, Maharashtra',phone1:'+91 88061 06752',phone2:'+91 96071 60484',whatsappNumber:'+91 88061 06752',email:'',enquiryAlertEmail:'',hours:{},serviceAreas:[],socialLinks:{},legalLinks:{},defaultSeo:{}}},{upsert:true});
  await Counter.updateOne({_id:'leadNumber'},{$setOnInsert:{value:0}},{upsert:true});
  return 'Seed complete. Existing records were left unchanged.';
}
if (process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
  const env=loadEnv(); await mongoose.connect(env.MONGODB_URI);
  try { console.log(await runSeed(env)); } finally { await mongoose.disconnect(); }
}
