import mongoose from 'mongoose';
import { HomeContent,Page,Service,LandingPage,Event,EventCategory,TrainingModule,StaffProfile,Faq,MediaAsset } from '../models/index.js';
import { HttpError } from '../utils/httpError.js';
import { recordAudit } from './audit.js';
import { containsPlaceholder } from './prelaunch.js';

export const contentTypes={services:{model:Service,target:'Service',required:['title','shortDescription','description']},'landing-pages':{model:LandingPage,target:'LandingPage',required:['title','intro','callToAction']},events:{model:Event,target:'Event',required:['title','city','description']},training:{model:TrainingModule,target:'TrainingModule',required:['title','description']},team:{model:StaffProfile,target:'StaffProfile',required:['displayName','role','introduction']},faqs:{model:Faq,target:'Faq',required:['question','answer']}};
export const fixedPageContentSlugs=new Set(['about','services','events','training','team','privacy']);
export const reservedLandingSlugs=new Set(['about','services','events','admin','api','home','training','team','contact','get-a-quote','privacy','robots.txt','sitemap.xml','favicon.ico','assets']);
export function serializeContent(doc){const value=doc.toObject?doc.toObject():doc;return {...value,hasUnpublishedChanges:value.status==='Published'&&value.draft!==null};}
const plain=value=>value?.toObject?value.toObject():value;
const contentFor=(doc,field)=>plain(doc[field]);
async function validatePublish(type,content){
  if(!content||typeof content!=='object'||Array.isArray(content))throw new HttpError(422,'A complete content object is required');
  const fields=contentTypes[type]?.required||[];
  const missing=fields.filter(key=>content[key]===undefined||content[key]===null||(typeof content[key]==='string'&&!content[key].trim()));
  if(missing.length)throw new HttpError(422,'Required content is missing',{fields:missing});
  if(type==='landing-pages'){
    const paragraphs=String(content.intro||'').split(/\n\s*\n/).map(value=>value.trim()).filter(Boolean);
    if(paragraphs.length!==2)throw new HttpError(422,'Landing page intro must contain exactly two paragraphs',{fields:['intro']});
    if(!Array.isArray(content.sections)||content.sections.length>8)throw new HttpError(422,'Landing pages support up to eight sections',{fields:['sections']});
    for(const [index,section] of (content.sections||[]).entries()){
      if(typeof section?.heading!=='string'||!section.heading.trim()||typeof section.body!=='string'||!section.body.trim()||section.body.length>1200)throw new HttpError(422,'Each landing page section needs a heading and a body of at most 1200 characters',{fields:[`sections.${index}`]});
      if(section.imageMediaId&&!await MediaAsset.exists({_id:section.imageMediaId,type:/^image\//}))throw new HttpError(422,'Landing page section images must be uploaded image assets',{fields:[`sections.${index}.imageMediaId`]});
      if(section.imageMediaId&&(!section.imageAltText||!String(section.imageAltText).trim()))throw new HttpError(422,'Add alt text for each landing page section image',{fields:[`sections.${index}.imageAltText`]});
    }
    if(!Array.isArray(content.areasCovered)||!content.areasCovered.length||content.areasCovered.some(area=>typeof area!=='string'||!area.trim()))throw new HttpError(422,'Add at least one area covered',{fields:['areasCovered']});
    if(containsPlaceholder(content))throw new HttpError(422,'Complete all required owner-provided landing page details before publishing');
    const serviceIds=content.serviceIds||[],faqIds=content.faqIds||[];
    if(!Array.isArray(serviceIds)||serviceIds.some(id=>!mongoose.isValidObjectId(id)))throw new HttpError(422,'Landing page service references must be valid IDs',{fields:['serviceIds']});
    if(!Array.isArray(faqIds)||faqIds.some(id=>!mongoose.isValidObjectId(id)))throw new HttpError(422,'Landing page FAQ references must be valid IDs',{fields:['faqIds']});
    if(serviceIds.length&&await Service.countDocuments({_id:{$in:serviceIds},status:'Published'})!==new Set(serviceIds.map(String)).size)throw new HttpError(422,'Landing pages can reference only published services',{fields:['serviceIds']});
    if(faqIds.length&&await Faq.countDocuments({_id:{$in:faqIds},status:'Published'})!==new Set(faqIds.map(String)).size)throw new HttpError(422,'Landing pages can reference only published FAQs',{fields:['faqIds']});
  }
  if(type==='events'&&(!content.categoryId||!mongoose.isValidObjectId(content.categoryId)))throw new HttpError(422,'A valid event category is required',{fields:['categoryId']});
  if(type==='events'&&!await EventCategory.exists({_id:content.categoryId}))throw new HttpError(422,'Event category does not exist',{fields:['categoryId']});
  if(type==='services'&&content.cardStyle==='photo'&&!content.coverImage)throw new HttpError(422,'Photo-style service cards require a cover photo',{fields:['coverImage']});
  if(type==='services'&&content.cardStyle!==undefined&&!['icon','photo'].includes(content.cardStyle))throw new HttpError(422,'Choose an icon or photo card style',{fields:['cardStyle']});
}
function modelFor(type){const config=contentTypes[type];if(!config)throw new HttpError(404,'Content type not found');return config;}
export function getContent(id,type){const {model}=modelFor(type);return model.findById(id).then(doc=>{if(!doc)throw new HttpError(404,'Content item not found');return doc;});}
async function log(req,action,type,doc,changedFields=[]){return recordAudit({adminId:req.admin._id,action,targetType:type,targetId:doc.id||doc._id,changedFields});}

export async function createContent(type,{slug,order=0,draft},req){
  const {model,target}=modelFor(type);
  if(!slug||!/^[-a-z0-9]+$/.test(slug)||!draft||typeof draft!=='object'||Array.isArray(draft))throw new HttpError(400,'A valid slug and complete draft object are required');
  if(type==='landing-pages'&&reservedLandingSlugs.has(slug))throw new HttpError(400,'This slug is reserved for an existing route');
  const doc=await model.create({slug,order,status:'Draft',draft,published:null,firstPublishedAt:null});
  await log(req,'content_created',target,doc,['slug','order','draft']);return serializeContent(doc);
}
export async function saveDraft(type,id,{draft,slug,order},req){
  const {target}=modelFor(type);const doc=await getContent(id,type);
  if(!draft||typeof draft!=='object'||Array.isArray(draft))throw new HttpError(400,'A complete draft object is required');
  const changed=['draft'];
  if(slug!==undefined&&slug!==doc.slug){if(doc.firstPublishedAt)throw new HttpError(409,'Slug cannot change after first publish');if(!/^[-a-z0-9]+$/.test(slug))throw new HttpError(400,'Slug must contain lowercase letters, numbers, and hyphens');if(type==='landing-pages'&&reservedLandingSlugs.has(slug))throw new HttpError(400,'This slug is reserved for an existing route');doc.slug=slug;changed.push('slug');}
  if(order!==undefined){if(!Number.isInteger(order))throw new HttpError(400,'Order must be an integer');doc.order=order;changed.push('order');}
  doc.draft=draft;doc.markModified('draft');await doc.save();await log(req,'draft_saved',target,doc,changed);return serializeContent(doc);
}
export async function publish(type,id,req){
  const {target}=modelFor(type);const doc=await getContent(id,type);const currentDraft=contentFor(doc,'draft');
  if(currentDraft!==null){await validatePublish(type,currentDraft);doc.published=currentDraft;doc.markModified('published');doc.draft=null;doc.markModified('draft');}
  else if(!doc.published)throw new HttpError(422,'There is no draft or published content to publish');
  doc.status='Published';doc.firstPublishedAt ||= new Date();await doc.save();await log(req,'content_published',target,doc,['status','published','draft','firstPublishedAt']);return serializeContent(doc);
}
export async function discard(type,id,req){const {target}=modelFor(type);const doc=await getContent(id,type);doc.draft=null;doc.markModified('draft');await doc.save();await log(req,'draft_discarded',target,doc,['draft']);return serializeContent(doc);}
export async function archive(type,id,req){const {target}=modelFor(type);const doc=await getContent(id,type);doc.status='Archived';await doc.save();await log(req,'content_archived',target,doc,['status']);return serializeContent(doc);}
export async function preview(type,id){const doc=await getContent(id,type);return {id:doc.id,slug:doc.slug,status:doc.status,content:contentFor(doc,'draft')??contentFor(doc,'published'),isDraft:doc.draft!==null};}
export async function deleteContent(type,id,req){const {target}=modelFor(type);const doc=await getContent(id,type);if(['services','landing-pages'].includes(type)&&doc.firstPublishedAt)throw new HttpError(409,'Content that has been published can only be archived');await doc.deleteOne();if(type==='services')await HomeContent.updateMany({},{$unset:{[`draft.serviceCardBackgrounds.${doc.id}`]:'',[`published.serviceCardBackgrounds.${doc.id}`]:''}});await log(req,'content_deleted',target,doc,['deleted']);return {id:doc.id};}
export async function listContent(type,{page=1,limit=20,status,search}={}){
  const {model}=modelFor(type);const query={};if(status)query.status=status;
  if(search){const escaped=search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');query.$or=[...['title','name','question','displayName','role','shortDescription'].flatMap(k=>[{[`draft.${k}`]:{$regex:escaped,$options:'i'}},{[`published.${k}`]:{$regex:escaped,$options:'i'}}])];}
  const [items,total]=await Promise.all([model.find(query).sort({order:1,createdAt:1}).skip((page-1)*limit).limit(limit),model.countDocuments(query)]);
  return {items:items.map(serializeContent),page,limit,total};
}
export async function reorder(type,items,req){const {model,target}=modelFor(type);if(!Array.isArray(items)||items.length===0)throw new HttpError(400,'A non-empty items array is required');const ids=new Set();for(const item of items){if(!mongoose.isValidObjectId(item.id)||!Number.isInteger(item.order)||ids.has(String(item.id)))throw new HttpError(400,'Each item needs a unique valid id and integer order');ids.add(String(item.id));}
  const docs=await model.find({_id:{$in:[...ids]}}).select('_id');if(docs.length!==ids.size)throw new HttpError(404,'One or more content items were not found');
  await model.bulkWrite(items.map(item=>({updateOne:{filter:{_id:item.id},update:{$set:{order:item.order}}}})));
  await recordAudit({adminId:req.admin._id,action:'content_reordered',targetType:target,targetId:'bulk',changedFields:['order']});return {updated:items.length};
}

export const fixedContent={
  homepage:{model:HomeContent,target:'HomeContent',key:{key:'home'}},pages:{model:Page,target:'Page'}
};
function supportedVideoUrl(value){
  if(typeof value!=='string'||!value.trim())return false;
  try{
    const url=new URL(value);
    if(url.protocol!=='https:')return false;
    if(['youtube.com','www.youtube.com','youtu.be','www.youtube-nocookie.com','player.vimeo.com','vimeo.com','www.vimeo.com'].includes(url.hostname))return true;
    return url.pathname.toLowerCase().endsWith('.mp4');
  }catch{return false;}
}
async function validateFixedPublish(kind,content){
  if(!content||typeof content!=='object'||Array.isArray(content))throw new HttpError(422,'A complete content object is required');
  const required=kind==='homepage'?[
    ['hero','label'],['hero','headline'],['hero','paragraph'],['hero','infoCardTitle'],['hero','infoCardText'],['about','heading'],['about','paragraph'],['teamApproach','heading'],['teamApproach','paragraph'],['quoteCard','label'],['quoteCard','heading'],['quoteCard','text']
  ]:[['heading'],['paragraph']];
  const textOk=value=>typeof value==='string'&&Boolean(value.trim());
  const missing=required.filter(path=>{let value=content;for(const key of path)value=value?.[key];return !textOk(value);}).map(path=>path.join('.'));
  if(kind==='homepage'){
    if(content.hero?.photoStyle!==undefined&&!['framed','cutout'].includes(content.hero.photoStyle))missing.push('hero.photoStyle');
    if(!Array.isArray(content.about?.tags)||content.about.tags.length!==2||content.about.tags.some(tag=>!textOk(tag)))missing.push('about.tags');
    if(!Array.isArray(content.whyCards)||content.whyCards.length!==4||content.whyCards.some(card=>!textOk(card?.title)||!textOk(card?.description)))missing.push('whyCards');
    if(!Array.isArray(content.steps)||content.steps.length!==4||content.steps.some(step=>!textOk(step?.title)||!textOk(step?.description)))missing.push('steps');
    const scale=content.hero?.modelSettings?.scale;
    if(scale!==undefined&&(!Number.isFinite(Number(scale))||Number(scale)<0.25||Number(scale)>3))missing.push('hero.modelSettings.scale');
    for(const axis of ['rotationX','rotationY','rotationZ']){const angle=content.hero?.modelSettings?.[axis];if(angle!==undefined&&(!Number.isFinite(Number(angle))||Number(angle)<-180||Number(angle)>180))missing.push(`hero.modelSettings.${axis}`);}
    const media=content.media||{};
    if(media.type==='image'&&media.mediaId&&!await MediaAsset.exists({_id:media.mediaId,type:/^image\//}))missing.push('media.mediaId');
    if(media.type==='video'){
      if(media.mediaId){if(!await MediaAsset.exists({_id:media.mediaId,type:'video/mp4'}))missing.push('media.mediaId');}
      else if(!supportedVideoUrl(media.videoUrl))missing.push('media.videoUrl');
    }
    if(content.hero?.modelMediaId&&!await MediaAsset.exists({_id:content.hero.modelMediaId,type:/^model\//}))missing.push('hero.modelMediaId');
    if(content.hero?.backgroundMediaId&&!await MediaAsset.exists({_id:content.hero.backgroundMediaId,type:/^image\//}))missing.push('hero.backgroundMediaId');
    const cardBackgrounds=content.serviceCardBackgrounds;
    if(cardBackgrounds!==undefined&&(!cardBackgrounds||typeof cardBackgrounds!=='object'||Array.isArray(cardBackgrounds)))missing.push('serviceCardBackgrounds');
    if(cardBackgrounds&&typeof cardBackgrounds==='object'&&!Array.isArray(cardBackgrounds)){
      const publishedServices=await Service.find({status:'Published'}).select('_id').lean();
      const publishedServiceIds=new Set(publishedServices.map(service=>String(service._id)));
      for(const [serviceId,mediaId]of Object.entries(cardBackgrounds)){
        if(!publishedServiceIds.has(serviceId))continue;
        if(!mongoose.isValidObjectId(mediaId)||!await MediaAsset.exists({_id:mediaId,type:/^image\//}))missing.push(`serviceCardBackgrounds.${serviceId}`);
      }
    }
  }
  if(kind==='pages'&&content.whyChoose!==undefined&&(!Array.isArray(content.whyChoose)||content.whyChoose.length>6||content.whyChoose.some(point=>!textOk(point?.title)||!textOk(point?.description))))missing.push('whyChoose');
  if(missing.length)throw new HttpError(422,'Required content is missing',{fields:missing});
}
function getFixedConfig(kind){const config=fixedContent[kind];if(!config)throw new HttpError(404,'Content type not found');return config;}
async function findFixed(kind,id){const config=getFixedConfig(kind);const doc=kind==='homepage'?await config.model.findOne(config.key):await config.model.findOne({slug:id});if(!doc)throw new HttpError(404,'Content item not found');return {config,doc};}
async function updateFixedFields(kind,config,doc,fields){
  if(kind==='homepage'){
    const updated=await config.model.findOneAndUpdate(config.key,{$set:fields},{new:true,runValidators:true});
    if(!updated)throw new HttpError(404,'Content item not found');
    return updated;
  }
  for(const [field,value] of Object.entries(fields)){doc[field]=value;doc.markModified(field);}
  await doc.save();
  return doc;
}
export async function listFixed(kind){const config=getFixedConfig(kind);const items=kind==='homepage'?await config.model.find(config.key):await config.model.find().sort({order:1,createdAt:1});return items.map(serializeContent);}
export async function getFixed(kind,id){const {doc}=await findFixed(kind,id);return serializeContent(doc);}
export async function saveFixedDraft(kind,id,{draft},req){const {config,doc}=await findFixed(kind,id);if(kind==='pages'&&!fixedPageContentSlugs.has(id))throw new HttpError(403,'This fixed page content is maintained in its own settings');if(!draft||typeof draft!=='object'||Array.isArray(draft))throw new HttpError(400,'A complete content object is required');const updated=await updateFixedFields(kind,config,doc,{draft});await recordAudit({adminId:req.admin._id,action:'draft_saved',targetType:config.target,targetId:updated.id,changedFields:['draft']});return serializeContent(updated);}
export async function publishFixed(kind,id,req){
  const {config,doc}=await findFixed(kind,id);
  if(kind==='pages'&&!fixedPageContentSlugs.has(id))throw new HttpError(403,'This fixed page content is maintained in its own settings');
  const fields={status:'Published',firstPublishedAt:doc.firstPublishedAt||new Date()};
  if(doc.draft!==null){const content=contentFor(doc,'draft');await validateFixedPublish(kind,content);fields.published=content;fields.draft=null;}
  else if(!doc.published)throw new HttpError(422,'There is no draft or published content to publish');
  const publishedDoc=await updateFixedFields(kind,config,doc,fields);
  await recordAudit({adminId:req.admin._id,action:'content_published',targetType:config.target,targetId:publishedDoc.id,changedFields:['published','draft']});
  return serializeContent(publishedDoc);
}
export async function discardFixed(kind,id,req){const {config,doc}=await findFixed(kind,id);if(kind==='pages'&&!fixedPageContentSlugs.has(id))throw new HttpError(403,'This fixed page content is maintained in its own settings');const updated=await updateFixedFields(kind,config,doc,{draft:null});await recordAudit({adminId:req.admin._id,action:'draft_discarded',targetType:config.target,targetId:updated.id,changedFields:['draft']});return serializeContent(updated);}
export async function previewFixed(kind,id){const {doc}=await findFixed(kind,id);return {id:doc.id,slug:doc.slug||'home',status:doc.status,content:contentFor(doc,'draft')??contentFor(doc,'published'),isDraft:doc.draft!==null,seo:doc.seo};}
