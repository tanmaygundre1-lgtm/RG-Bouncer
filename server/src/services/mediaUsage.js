import { HomeContent,Page,Service,LandingPage,Event,TrainingModule,StaffProfile,Faq,SiteSettings } from '../models/index.js';

const models=[['homeContent',HomeContent],['pages',Page],['services',Service],['landingPages',LandingPage],['events',Event],['trainingModules',TrainingModule],['staffProfiles',StaffProfile],['faqs',Faq],['siteSettings',SiteSettings]];
const mediaField=key=>/mediaid$/i.test(key)||/image/i.test(key)||/photo/i.test(key);
function mediaId(value){if(value&&typeof value==='object'&&value._bsontype==='ObjectId')return String(value);if(typeof value==='string'&&/^[a-f\d]{24}$/i.test(value))return value;return null;}
function findReferences(value,target,path,refs){
  if(Array.isArray(value)){value.forEach((entry,index)=>findReferences(entry,target,`${path}[${index}]`,refs));return;}
  if(!value||typeof value!=='object'||value._bsontype==='ObjectId')return;
  for(const [key,child]of Object.entries(value)){
    const next=path?`${path}.${key}`:key;
    if(key==='serviceCardBackgrounds'&&child&&typeof child==='object'&&!Array.isArray(child)){for(const [serviceId,assetId]of Object.entries(child))if(mediaId(assetId)===target)refs.push(`${next}.${serviceId}`);}
    else if(mediaField(key)&&mediaId(child)===target)refs.push(next);
    if(child&&typeof child==='object')findReferences(child,target,next,refs);
  }
}
export async function findMediaUsage(id){const target=String(id);const used=[];
  for(const [collection,model]of models){const docs=await model.find({}).lean();for(const doc of docs){const refs=[];findReferences(doc,target,'',refs);for(const path of refs)used.push({collection,id:String(doc._id),...(doc.slug?{slug:doc.slug}:{}),status:doc.status||undefined,fields:[path]});}}
  return used;
}
