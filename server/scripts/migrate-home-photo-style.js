import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { loadEnv } from '../src/config/env.js';
import { HomeContent } from '../src/models/index.js';

export async function migrateHomePhotoStyle(){
  const home=await HomeContent.findOne({key:'home'}).lean();if(!home)return {updated:false};
  const set={};for(const field of ['draft','published'])if(home[field]?.hero&&!Object.hasOwn(home[field].hero,'photoStyle'))set[`${field}.hero.photoStyle`]='framed';
  if(Object.keys(set).length)await HomeContent.updateOne({_id:home._id},{$set:set});
  return {updated:Object.keys(set).length>0};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const env=loadEnv();await mongoose.connect(env.MONGODB_URI);
  try{console.log(await migrateHomePhotoStyle());}finally{await mongoose.disconnect();}
}
