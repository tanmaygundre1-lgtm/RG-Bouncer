import mongoose from 'mongoose';
import { MediaAsset,HomeContent,Page,Service,LandingPage,Event,EventCategory,TrainingModule,StaffProfile,Faq,SiteSettings } from '../models/index.js';

const MEDIA_KEYS=new Set(['mediaId','coverImage','coverMediaId','iconMediaId','modelMediaId','backgroundMediaId','photo','image','imageMediaId','shareImage','logoMediaId','faviconMediaId']);
const toPlain=value=>value?.toObject?value.toObject():value;
function collect(value,ids,key=''){if(Array.isArray(value)){for(const item of value)collect(item,ids);return;}if(!value||typeof value!=='object'||value._bsontype==='ObjectId')return;if(key==='serviceCardBackgrounds'){for(const mediaId of Object.values(value))if(mediaId&&mongoose.isValidObjectId(mediaId))ids.add(String(mediaId));return;}for(const [field,child]of Object.entries(value)){if(MEDIA_KEYS.has(field)&&child&&mongoose.isValidObjectId(child))ids.add(String(child));else if(child&&typeof child==='object')collect(child,ids,field);}}
function replace(value,media,key=''){
  if(Array.isArray(value))return value.map(item=>replace(item,media));
  if(value instanceof Date)return value;
  if(Buffer.isBuffer(value))return value.toString('base64');
  if(key==='serviceCardBackgrounds'){if(!value||typeof value!=='object'||Array.isArray(value))return {};return Object.fromEntries(Object.entries(value).map(([serviceId,rawId])=>{const id=String(rawId?._bsontype==='ObjectId'?rawId:rawId);const asset=media.get(id);return [serviceId,asset?{id,url:asset.url,altText:asset.altText,type:asset.type}:null];}));}
  if(value&&typeof value==='object'&&value._bsontype==='ObjectId'){
    const id=String(value);if(MEDIA_KEYS.has(key)){const asset=media.get(id);return asset?{id,url:asset.url,altText:asset.altText,type:asset.type}:null;}return id;
  }
  if(value&&typeof value==='object'){const out={};for(const [field,child]of Object.entries(value)){if(MEDIA_KEYS.has(field)&&child){const id=String(child?._bsontype==='ObjectId'?child:child);const asset=media.get(id);out[field]=asset?{id,url:asset.url,altText:asset.altText,type:asset.type}:null;}else out[field]=replace(child,media,field);}return out;}
  return value;
}
export async function resolveMediaReferences(input){
  const value=toPlain(input);const ids=new Set();collect(value,ids);let media=new Map();
  if(ids.size){const assets=await MediaAsset.find({_id:{$in:[...ids]}}).select('_id url altText type').maxTimeMS(5000).lean();media=new Map(assets.map(asset=>[String(asset._id),asset]));}
  return replace(value,media);
}
const version=(doc,seo)=>({id:String(doc._id),slug:doc.slug,order:doc.order,content:doc.published,...(seo?{seo:doc.seo}:{})});
export async function homepageData(){
  const [home,homePage,services,events,faqs]=await Promise.all([
    HomeContent.findOne({key:'home',status:'Published'}).maxTimeMS(5000).lean(),Page.findOne({slug:'home',status:'Published'}).maxTimeMS(5000).lean(),
    Service.find({status:'Published'}).sort({order:1,createdAt:1}).limit(6).maxTimeMS(5000).lean(),
    Event.aggregate([
      {$match:{status:'Published','published.gallery.showOnHome':true}},
      {$unwind:'$published.gallery'},
      {$match:{'published.gallery.showOnHome':true}},
      {$sort:{'published.date':-1,'published.gallery.order':1}},
      {$limit:8},
      {$project:{_id:0,eventSlug:'$slug',eventTitle:'$published.title',eventDate:'$published.date',categoryId:'$published.categoryId',mediaId:'$published.gallery.mediaId',caption:'$published.gallery.caption',order:'$published.gallery.order'}}
    ]).option({maxTimeMS:5000}),
    Faq.find({status:'Published'}).sort({order:1,createdAt:1}).maxTimeMS(5000).lean()
  ]);
  const categoryIds=new Set(events.map(photo=>String(photo.categoryId||'')).filter(Boolean));
  const categories=categoryIds.size?await EventCategory.find({_id:{$in:[...categoryIds]}}).maxTimeMS(5000).lean():[];const categoryMap=new Map(categories.map(c=>[String(c._id),{id:String(c._id),name:c.name,slug:c.slug}]));
  const populatedGallery=events.map(photo=>({...photo,category:categoryMap.get(String(photo.categoryId))||null}));
  const homepageServiceIds=new Set(services.map(item=>String(item._id)));
  const savedBackgrounds=home?.published?.serviceCardBackgrounds;
  const serviceCardBackgrounds=Object.fromEntries(Object.entries(savedBackgrounds&&typeof savedBackgrounds==='object'&&!Array.isArray(savedBackgrounds)?savedBackgrounds:{}).filter(([serviceId])=>homepageServiceIds.has(serviceId)));
  const content=home?.published?{...home.published,serviceCardBackgrounds}:null;
  return resolveMediaReferences({content,seo:homePage?.seo||null,services:services.map(item=>version(item)),gallery:populatedGallery,galleryCategories:[...new Map(populatedGallery.filter(x=>x.category).map(x=>[x.category.id,x.category])).values()],faqs:faqs.map(item=>({id:String(item._id),order:item.order,content:item.published}))});
}
export async function publicPage(slug){const page=await Page.findOne({slug,status:'Published'}).maxTimeMS(5000).lean();if(!page)return null;return resolveMediaReferences({slug:page.slug,content:page.published,seo:page.seo});}
export async function publicServices(slug){const query={status:'Published',...(slug?{slug}:{})};const docs=await Service.find(query).sort({order:1,createdAt:1}).maxTimeMS(5000).lean();if(slug&&!docs.length)return null;const result=await resolveMediaReferences(docs.map(item=>version(item)));return slug?result[0]:result;}
export async function publicLandingPages(slug){
  if(slug){
    const page=await LandingPage.findOne({slug,status:'Published',published:{$ne:null}}).maxTimeMS(5000).lean();
    if(!page)return null;
    const [serviceDocs,faqDocs]=await Promise.all([
      page.published?.serviceIds?.length?Service.find({_id:{$in:page.published.serviceIds},status:'Published'}).sort({order:1,createdAt:1}).lean():[],
      page.published?.faqIds?.length?Faq.find({_id:{$in:page.published.faqIds},status:'Published'}).lean():[]
    ]);
    const serviceOrder=new Map((page.published?.serviceIds||[]).map((id,index)=>[String(id),index]));
    const faqOrder=new Map((page.published?.faqIds||[]).map((id,index)=>[String(id),index]));
    const services=serviceDocs.sort((a,b)=>serviceOrder.get(String(a._id))-serviceOrder.get(String(b._id))).map(item=>version(item));
    const faqs=faqDocs.sort((a,b)=>faqOrder.get(String(a._id))-faqOrder.get(String(b._id))).map(item=>({id:String(item._id),content:item.published}));
    return resolveMediaReferences({...version(page),content:{...page.published,serviceIds:services,faqIds:faqs}});
  }
  const pages=await LandingPage.find({status:'Published',published:{$ne:null}}).sort({order:1,createdAt:1}).select('slug order published.title').maxTimeMS(5000).lean();
  return pages.map(page=>({id:String(page._id),slug:page.slug,order:page.order,content:{title:page.published?.title||''}}));
}
export async function publicEvents(slug,{page=1,limit=12}={}){
  const query={status:'Published',...(slug?{slug}:{})};
  const docsQuery=Event.find(query).sort({'published.date':-1,createdAt:-1}).maxTimeMS(5000);
  if(slug)docsQuery.limit(1);else docsQuery.skip((page-1)*limit).limit(limit);
  const [docs,total]=await Promise.all([docsQuery.lean(),slug?Promise.resolve(null):Event.countDocuments(query).maxTimeMS(5000)]);
  if(slug&&!docs.length)return null;
  const ids=[...new Set(docs.map(item=>item.published?.categoryId).filter(Boolean).map(String))];
  const categories=ids.length?await EventCategory.find({_id:{$in:ids}}).maxTimeMS(5000).lean():[];
  const categoryMap=new Map(categories.map(c=>[String(c._id),{id:String(c._id),name:c.name,slug:c.slug}]));
  const events=docs.map(item=>({...version(item),category:categoryMap.get(String(item.published?.categoryId))||null}));
  if(slug)return resolveMediaReferences(events[0]);
  return resolveMediaReferences({events,categories:[...categoryMap.values()],page,limit,total});
}
export async function publicTraining(){const docs=await TrainingModule.find({status:'Published'}).sort({order:1,createdAt:1}).maxTimeMS(5000).lean();return resolveMediaReferences(docs.map(item=>version(item)));}
export async function publicTeam(){const docs=await StaffProfile.find({status:'Published'}).sort({order:1,createdAt:1}).maxTimeMS(5000).lean();return resolveMediaReferences(docs.map(item=>version(item)));}
export async function publicFaqs(){const docs=await Faq.find({status:'Published'}).sort({order:1,createdAt:1}).maxTimeMS(5000).lean();return docs.map(item=>({id:String(item._id),order:item.order,content:item.published}));}
export async function publicSettings(){const settings=await SiteSettings.findOne({key:'main'}).maxTimeMS(5000).lean();if(!settings)return null;const publicSettings={...settings};for(const field of ['enquiryAlertEmail','_id','__v','key','createdAt','updatedAt'])delete publicSettings[field];return resolveMediaReferences(publicSettings);}
