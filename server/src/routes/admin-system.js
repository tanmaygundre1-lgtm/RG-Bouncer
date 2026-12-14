import { Router } from 'express';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AdminUser,AuditLog,Counter,Event,Faq,HomeContent,Lead,MediaAsset,Page,Service,SiteSettings,StaffProfile,TrainingModule } from '../models/index.js';
import { asyncRoute,HttpError } from '../utils/httpError.js';
import { recordAudit } from '../services/audit.js';

const router=Router();
const pageArgs=z.object({page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(20)});
const seoSchema=z.object({title:z.string().max(100).optional(),description:z.string().max(300).optional(),shareImage:z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),canonicalUrl:z.string().max(500).optional(),noIndex:z.boolean().optional()}).strict();
const httpsOrEmpty=z.string().url().or(z.literal('')).refine(value=>value===''||new URL(value).protocol==='https:','Must be an HTTPS URL or empty');
const settingsSchema=z.object({businessName:z.string().trim().min(1).max(150).optional(),logoMediaId:z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),faviconMediaId:z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),address:z.string().max(500).optional(),streetAddress:z.string().max(200).optional(),addressLocality:z.string().max(100).optional(),addressRegion:z.string().max(100).optional(),postalCode:z.string().max(20).optional(),addressCountry:z.string().max(2).optional(),latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional(),mapEmbedUrl:z.string().refine(value=>value===''||/^https:\/\/www\.google\.com\/maps\/embed(?:\/|$)/i.test(value),'Must be a Google Maps embed URL or empty').optional(),phone1:z.string().max(40).optional(),phone2:z.string().max(40).optional(),whatsappNumber:z.string().max(40).optional(),email:z.string().email().or(z.literal('')).optional(),enquiryAlertEmail:z.string().email().or(z.literal('')).optional(),hours:z.record(z.unknown()).optional(),serviceAreas:z.array(z.string().max(100)).max(100).optional(),socialLinks:z.record(httpsOrEmpty).optional(),legalLinks:z.record(httpsOrEmpty).optional()}).strict();

function audit(req,action,targetType,targetId,changedFields){return recordAudit({adminId:req.admin._id,action,targetType,targetId,changedFields});}
function pagedResult(items,total,page,limit){return {items,page,limit,total};}
function slugPage(value){if(!['home','about','services','events','training','team','contact','get-a-quote','privacy'].includes(value))throw new HttpError(404,'Page not found');return value;}

router.get('/diagnostics/network',(req,res)=>res.json({ip:req.ip,ips:req.ips,xForwardedFor:req.get('x-forwarded-for')??null,trustProxyHops:req.app.get('trust proxy')}));

async function invalidateAdminSessions(req,adminId){
  const admin=await AdminUser.findById(adminId).select('+sessionIds');if(!admin)return;
  const ids=new Set(admin.sessionIds||[]);
  const collection=mongoose.connection.db?.collection('sessions');
  if(collection){const stored=await collection.find({}).project({_id:1,session:1}).toArray();for(const entry of stored){let session=entry.session;try{if(typeof session==='string')session=JSON.parse(session);}catch{continue;}if(String(session?.adminId||'')===String(adminId))ids.add(String(entry._id));}}
  const store=req.sessionStore;
  const settled=await Promise.allSettled([...ids].map(id=>new Promise((resolve,reject)=>store.destroy(id,error=>error?reject(error):resolve()))));
  await AdminUser.updateOne({_id:adminId},{$set:{sessionIds:[]}});
  if(settled.some(result=>result.status==='rejected'))throw new HttpError(503,'Some admin sessions could not be invalidated');
}
async function withAdminDeactivationLock(action){
  const lockId='adminDeactivationLock';
  try{await Counter.updateOne({_id:lockId},{$setOnInsert:{value:0,lockedUntil:new Date(0)}},{upsert:true});}catch(error){if(error.code!==11000)throw error;}
  const owner=new mongoose.Types.ObjectId().toString();let lock;
  for(let attempt=0;attempt<80&&!lock;attempt++){
    lock=await Counter.findOneAndUpdate({_id:lockId,lockedUntil:{$lt:new Date()}},{$set:{lockedUntil:new Date(Date.now()+30000),lockOwner:owner}},{new:true});
    if(!lock)await new Promise(resolve=>setTimeout(resolve,25));
  }
  if(!lock)throw new HttpError(503,'Admin account update is busy; try again');
  try{return await action();}finally{await Counter.updateOne({_id:lockId,lockOwner:owner},{$set:{lockedUntil:new Date(0)},$unset:{lockOwner:1}});}
}

router.get('/settings',asyncRoute(async(_req,res)=>{const settings=await SiteSettings.findOne({key:'main'});if(!settings)throw new HttpError(404,'Settings not found');const result=settings.toObject();delete result._id;delete result.__v;res.json(result);}));
router.put('/settings',asyncRoute(async(req,res)=>{const values=settingsSchema.parse(req.body);if(!Object.keys(values).length)throw new HttpError(400,'At least one settings field is required');const imageIds=[values.logoMediaId,values.faviconMediaId].filter(Boolean);if(imageIds.length&&await MediaAsset.countDocuments({_id:{$in:imageIds}})!==new Set(imageIds).size)throw new HttpError(400,'A selected settings image does not exist');let settings=await SiteSettings.findOne({key:'main'});if(!settings)settings=await SiteSettings.create({key:'main',...values});else{for(const [field,value]of Object.entries(values))settings.set(field,value);await settings.save();}await audit(req,'settings_updated','SiteSettings','main',Object.keys(values));const result=settings.toObject();delete result._id;delete result.__v;res.json(result);}));

router.get('/seo',asyncRoute(async(_req,res)=>{const [pages,settings]=await Promise.all([Page.find().sort({slug:1}).select('slug seo').lean(),SiteSettings.findOne({key:'main'}).select('defaultSeo').lean()]);res.json({pages,defaults:settings?.defaultSeo||{}});}));
router.put('/seo/defaults',asyncRoute(async(req,res)=>{const values=seoSchema.parse(req.body);if(!Object.keys(values).length)throw new HttpError(400,'At least one SEO field is required');if(values.shareImage&&!(await MediaAsset.exists({_id:values.shareImage})))throw new HttpError(400,'SEO image does not exist');if(!await SiteSettings.exists({key:'main'}))await SiteSettings.create({key:'main'});const update=Object.fromEntries(Object.entries(values).map(([key,value])=>[`defaultSeo.${key}`,value]));await SiteSettings.updateOne({key:'main'},{$set:update});await audit(req,'seo_updated','SiteSettings','main',Object.keys(values).map(key=>`defaultSeo.${key}`));const settings=await SiteSettings.findOne({key:'main'}).select('defaultSeo').lean();res.json(settings?.defaultSeo||{});}));
router.put('/seo/pages/:slug',asyncRoute(async(req,res)=>{const slug=slugPage(req.params.slug);const values=seoSchema.parse(req.body);if(!Object.keys(values).length)throw new HttpError(400,'At least one SEO field is required');if(values.shareImage&&!(await MediaAsset.exists({_id:values.shareImage})))throw new HttpError(400,'SEO image does not exist');const page=await Page.findOne({slug});if(!page)throw new HttpError(404,'Page not found');page.seo={...page.seo?.toObject?.(),...values};await page.save();await audit(req,'seo_updated','Page',page.id,Object.keys(values).map(key=>`seo.${key}`));res.json({slug:page.slug,seo:page.seo});}));

router.get('/users',asyncRoute(async(req,res)=>{const {page,limit}=pageArgs.parse(req.query);const query={};if(req.query.active!==undefined)query.active=req.query.active==='true';const [items,total]=await Promise.all([AdminUser.find(query).select('name email active lastLogin createdAt updatedAt').sort({createdAt:1}).skip((page-1)*limit).limit(limit).lean(),AdminUser.countDocuments(query)]);res.json(pagedResult(items,total,page,limit));}));
router.post('/users',asyncRoute(async(req,res)=>{const body=z.object({name:z.string().trim().min(1).max(100),email:z.string().email().max(254),password:z.string().min(12).max(128)}).strict().parse(req.body);const user=await AdminUser.create({name:body.name,email:body.email.toLowerCase(),passwordHash:await bcrypt.hash(body.password,12),active:true});await audit(req,'admin_created','AdminUser',user.id,['name','email','active']);res.status(201).json({id:user.id,name:user.name,email:user.email,active:user.active,createdAt:user.createdAt});}));
router.patch('/users/:id',asyncRoute(async(req,res)=>{const body=z.object({name:z.string().trim().min(1).max(100).optional(),active:z.boolean().optional()}).strict().refine(value=>Object.keys(value).length>0).parse(req.body);const target=await AdminUser.findById(req.params.id);if(!target)throw new HttpError(404,'Admin account not found');const deactivating=body.active===false&&target.active;
  if(deactivating){if(String(target._id)===String(req.admin._id))throw new HttpError(409,'An admin cannot deactivate their own account');await withAdminDeactivationLock(async()=>{const activeCount=await AdminUser.countDocuments({active:true});if(activeCount<=1)throw new HttpError(409,'The last active admin cannot be deactivated');target.active=false;if(body.name!==undefined)target.name=body.name;await target.save();await invalidateAdminSessions(req,target._id);});}
  else{if(body.name!==undefined)target.name=body.name;if(body.active!==undefined)target.active=body.active;await target.save();}
  await audit(req,deactivating?'admin_deactivated':'admin_updated','AdminUser',target.id,Object.keys(body));res.json({id:target.id,name:target.name,email:target.email,active:target.active,lastLogin:target.lastLogin});}));
router.post('/users/:id/reset-password',asyncRoute(async(req,res)=>{const {password,currentPassword}=z.object({password:z.string().min(12).max(128),currentPassword:z.string().min(1).max(128).optional()}).strict().parse(req.body);const isOwnAccount=String(req.params.id)===String(req.admin._id);const user=await AdminUser.findById(req.params.id).select('+passwordHash');if(!user)throw new HttpError(404,'Admin account not found');if(isOwnAccount){if(!currentPassword)throw new HttpError(400,'Current password is required');if(!(await bcrypt.compare(currentPassword,user.passwordHash)))throw new HttpError(403,'Current password is incorrect');}user.passwordHash=await bcrypt.hash(password,12);await user.save();await invalidateAdminSessions(req,user._id);await audit(req,'admin_password_reset','AdminUser',user.id,['passwordHash']);res.status(204).end();}));

router.get('/dashboard',asyncRoute(async(_req,res)=>{const [leadTotal,newLeads,followUpLeads,publishedServices,publishedEvents,drafts,latestLeads,recentActivity]=await Promise.all([
  Lead.countDocuments(),Lead.countDocuments({status:'New'}),Lead.countDocuments({status:{$in:['Contacted','Qualified','Quoted']}}),Service.countDocuments({status:'Published'}),Event.countDocuments({status:'Published'}),
  Promise.all([HomeContent.countDocuments({draft:{$ne:null}}),Page.countDocuments({draft:{$ne:null}}),Service.countDocuments({status:'Draft'}),Service.countDocuments({status:'Published',draft:{$ne:null}}),Event.countDocuments({status:'Draft'}),Event.countDocuments({status:'Published',draft:{$ne:null}}),TrainingModule.countDocuments({status:'Draft'}),TrainingModule.countDocuments({status:'Published',draft:{$ne:null}}),StaffProfile.countDocuments({status:'Draft'}),StaffProfile.countDocuments({status:'Published',draft:{$ne:null}}),Faq.countDocuments({status:'Draft'}),Faq.countDocuments({status:'Published',draft:{$ne:null}})]).then(counts=>counts.reduce((a,b)=>a+b,0)),
  Lead.find().sort({createdAt:-1}).limit(5).select('leadNumber name phone serviceName location status createdAt').lean(),AuditLog.find().sort({time:-1}).limit(10).select('adminId action targetType targetId changedFields time').populate('adminId','name email').lean()
]);res.json({leads:{total:leadTotal,new:newLeads,followUp:followUpLeads,latest:latestLeads},content:{publishedServices,publishedEvents,drafts},activity:recentActivity});}));

router.get('/audit-logs',asyncRoute(async(req,res)=>{const {page,limit}=pageArgs.parse(req.query);const query={};for(const key of ['action','targetType','adminId'])if(req.query[key])query[key]=key==='adminId'?req.query[key]:String(req.query[key]).slice(0,100);if(query.adminId&&!mongoose.isValidObjectId(query.adminId))throw new HttpError(400,'Invalid admin ID');if(req.query.from||req.query.to){query.time={};if(req.query.from)query.time.$gte=new Date(req.query.from);if(req.query.to)query.time.$lte=new Date(req.query.to);if(Object.values(query.time).some(d=>Number.isNaN(d.getTime())))throw new HttpError(400,'Invalid date filter');}const [items,total]=await Promise.all([AuditLog.find(query).sort({time:-1}).skip((page-1)*limit).limit(limit).select('adminId action targetType targetId changedFields time').populate('adminId','name email').lean(),AuditLog.countDocuments(query)]);res.json(pagedResult(items,total,page,limit));}));

export { invalidateAdminSessions };
export default router;
