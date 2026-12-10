import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { loadEnv } from '../src/config/env.js';
import { Service } from '../src/models/index.js';
import { services } from '../src/services/seedData.js';

export async function migrateServiceCardOptions(){
  const updates=[];
  for(const service of await Service.find({}).select('draft published').lean()){
    const set={};
    for(const field of ['draft','published']){
      const content=service[field];if(!content||typeof content!=='object')continue;
      if(!Object.hasOwn(content,'cardStyle'))set[`${field}.cardStyle`]='icon';
      if(!Object.hasOwn(content,'iconMediaId'))set[`${field}.iconMediaId`]=null;
    }
    if(Object.keys(set).length)updates.push({updateOne:{filter:{_id:service._id},update:{$set:set}}});
  }
  if(updates.length)await Service.bulkWrite(updates);
  const seventh=services.find(service=>service.slug==='security-equipment');
  const insert=await Service.updateOne({slug:'security-equipment'},{$setOnInsert:{...seventh,firstPublishedAt:new Date()}},{upsert:true});
  return {updated:updates.length,inserted:insert.upsertedCount===1};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const env=loadEnv();await mongoose.connect(env.MONGODB_URI);
  try{console.log(await migrateServiceCardOptions());}finally{await mongoose.disconnect();}
}
