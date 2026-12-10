import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { loadEnv } from '../src/config/env.js';
import { HomeContent } from '../src/models/index.js';

export async function migrateHomeServiceCardBackgrounds(){
  const updates=[];
  for(const home of await HomeContent.find({key:'home'}).select('draft published').lean()){
    const set={};
    for(const field of ['draft','published']){
      const content=home[field];
      if(!content||typeof content!=='object'||Array.isArray(content))continue;
      if(!content.serviceCardBackgrounds||typeof content.serviceCardBackgrounds!=='object'||Array.isArray(content.serviceCardBackgrounds))set[`${field}.serviceCardBackgrounds`]={};
    }
    if(Object.keys(set).length)updates.push({updateOne:{filter:{_id:home._id},update:{$set:set}}});
  }
  if(updates.length)await HomeContent.bulkWrite(updates);
  return {updated:updates.length};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const env=loadEnv();await mongoose.connect(env.MONGODB_URI);
  try{console.log(await migrateHomeServiceCardBackgrounds());}finally{await mongoose.disconnect();}
}
