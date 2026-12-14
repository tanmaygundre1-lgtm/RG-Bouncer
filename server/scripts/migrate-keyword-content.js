import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { loadEnv } from '../src/config/env.js';
import { Faq, LandingPage, Page, Service } from '../src/models/index.js';
import { keywordServices, landingPages } from '../src/services/seedData.js';

const updatedQuote={
  heading:'Get an affordable security quote in Pune',
  paragraph:'Request a free quote and discuss transparent pricing for the security services you need. We will review your requirements and explain the options before you decide.'
};

export async function migrateKeywordContent(){
  let servicesInserted=0,landingPagesInserted=0,aboutFieldsAdded=0,quoteFieldsUpdated=0;
  for(const item of keywordServices){
    const result=await Service.updateOne({slug:item.slug},{$setOnInsert:{...item,firstPublishedAt:null}},{upsert:true});
    servicesInserted+=result.upsertedCount||0;
  }
  const serviceDocs=await Service.find({slug:{$in:['bouncer-services','event-security','door-security','crowd-control','corporate-security','security-guard-services']}}).select('_id slug').lean();
  const faqDocs=await Faq.find({slug:{$in:['booking-notice','female-personnel','background-checks','areas-served']}}).select('_id').lean();
  const serviceIds=new Map(serviceDocs.map(item=>[item.slug,item._id]));
  for(const item of landingPages){
    const slugs=item.slug==='bouncer-services-in-warje-pune'?['bouncer-services','event-security','door-security']:item.slug==='bouncer-services-in-pune'?['bouncer-services','event-security','door-security','crowd-control']:['corporate-security','security-guard-services','event-security'];
    const draft={...item.draft,serviceIds:slugs.map(slug=>serviceIds.get(slug)).filter(Boolean),faqIds:faqDocs.map(faq=>faq._id)};
    const result=await LandingPage.updateOne({slug:item.slug},{$setOnInsert:{...item,draft,firstPublishedAt:null}},{upsert:true});
    landingPagesInserted+=result.upsertedCount||0;
  }
  const about=await Page.findOne({slug:'about'}).lean();
  if(about){
    const set={};
    for(const version of ['draft','published']){
      const content=about[version];
      if(!content||typeof content!=='object')continue;
      if(!Object.hasOwn(content,'whyChoose'))set[`${version}.whyChoose`]=[];
      if(!Object.hasOwn(content,'psaraLicenceNumber'))set[`${version}.psaraLicenceNumber`]='';
    }
    if(Object.keys(set).length){await Page.updateOne({_id:about._id},{$set:set});aboutFieldsAdded=Object.keys(set).length;}
  }
  const quote=await Page.findOne({slug:'get-a-quote'}).lean();
  if(quote){
    const set={};
    for(const version of ['draft','published']){
      const content=quote[version];
      if(content?.heading==='Get a quote')set[`${version}.heading`]=updatedQuote.heading;
      if(content?.paragraph==='Share a few details about the security services you need.')set[`${version}.paragraph`]=updatedQuote.paragraph;
    }
    if(Object.keys(set).length){await Page.updateOne({_id:quote._id},{$set:set});quoteFieldsUpdated=Object.keys(set).length;}
  }
  return {servicesInserted,landingPagesInserted,aboutFieldsAdded,quoteFieldsUpdated};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const env=loadEnv();await mongoose.connect(env.MONGODB_URI);
  try{console.log(await migrateKeywordContent());}finally{await mongoose.disconnect();}
}
