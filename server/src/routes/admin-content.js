import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute,HttpError } from '../utils/httpError.js';
import { archive,createContent,deleteContent,discard,discardFixed,getContent,getFixed,listContent,listFixed,preview,previewFixed,publish,publishFixed,reorder,saveDraft,saveFixedDraft,serializeContent } from '../services/publishing.js';
import { Event,EventCategory } from '../models/index.js';
import { recordAudit } from '../services/audit.js';

const router=Router();
const jsonObject=z.record(z.unknown()).refine(value=>Object.keys(value).length>0,'Content object cannot be empty');
const pageQuery=z.object({page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(20),status:z.enum(['Draft','Published','Archived']).optional(),search:z.string().trim().max(100).optional()});
const kindSchema=z.enum(['services','landing-pages','events','training','team','faqs']);
const itemSchema=z.object({slug:z.string().regex(/^[-a-z0-9]+$/),order:z.number().int().default(0),draft:jsonObject}).strict();
const updateSchema=z.object({slug:z.string().regex(/^[-a-z0-9]+$/).optional(),order:z.number().int().optional(),draft:jsonObject}).strict();
const fixedSchema=z.object({draft:jsonObject}).strict();
function kind(req){const parsed=kindSchema.safeParse(req.params.kind);if(!parsed.success)throw new HttpError(404,'Content type not found');return parsed.data;}
function output(res,data,status=200){return res.status(status).json(data);}

// Fixed homepage and page APIs are registered before generic content routes.
router.get('/homepage',asyncRoute(async(_req,res)=>output(res,(await listFixed('homepage'))[0]||null)));
router.put('/homepage',asyncRoute(async(req,res)=>{const body=fixedSchema.parse(req.body);output(res,await saveFixedDraft('homepage','home',body,req));}));
router.post('/homepage/publish',asyncRoute(async(req,res)=>output(res,await publishFixed('homepage','home',req))));
router.post('/homepage/discard',asyncRoute(async(req,res)=>output(res,await discardFixed('homepage','home',req))));
router.get('/homepage/preview',asyncRoute(async(_req,res)=>output(res,await previewFixed('homepage','home'))));
router.post('/homepage',(_req,res)=>res.status(405).json({error:'Homepage content is a fixed record'}));
router.delete('/homepage',(_req,res)=>res.status(405).json({error:'Homepage content is a fixed record'}));
router.get('/pages',asyncRoute(async(_req,res)=>output(res,await listFixed('pages'))));
router.get('/pages/:slug/preview',asyncRoute(async(req,res)=>output(res,await previewFixed('pages',req.params.slug))));
router.post('/pages/:slug/publish',asyncRoute(async(req,res)=>output(res,await publishFixed('pages',req.params.slug,req))));
router.post('/pages/:slug/discard',asyncRoute(async(req,res)=>output(res,await discardFixed('pages',req.params.slug,req))));
router.get('/pages/:slug',asyncRoute(async(req,res)=>output(res,await getFixed('pages',req.params.slug))));
router.put('/pages/:slug',asyncRoute(async(req,res)=>output(res,await saveFixedDraft('pages',req.params.slug,fixedSchema.parse(req.body),req))));
router.post('/pages',(_req,res)=>res.status(405).json({error:'Pages are fixed records'}));
router.delete('/pages/:slug',(_req,res)=>res.status(405).json({error:'Pages are fixed records'}));
router.post('/pages/:slug/archive',(_req,res)=>res.status(405).json({error:'Fixed pages cannot be archived'}));

for(const [kind,slug] of [['training','training'],['team','team']]){
  router.get(`/${kind}/page`,asyncRoute(async(_req,res)=>output(res,await getFixed('pages',slug))));
  router.get(`/${kind}/page/preview`,asyncRoute(async(_req,res)=>output(res,await previewFixed('pages',slug))));
  router.put(`/${kind}/page`,asyncRoute(async(req,res)=>output(res,await saveFixedDraft('pages',slug,fixedSchema.parse(req.body),req))));
  router.post(`/${kind}/page/publish`,asyncRoute(async(req,res)=>output(res,await publishFixed('pages',slug,req))));
  router.post(`/${kind}/page/discard`,asyncRoute(async(req,res)=>output(res,await discardFixed('pages',slug,req))));
}

router.get('/events/categories',asyncRoute(async(_req,res)=>output(res,await EventCategory.find().sort({order:1,createdAt:1}))));
router.post('/events/categories',asyncRoute(async(req,res)=>{const body=z.object({name:z.string().trim().min(1).max(100),slug:z.string().regex(/^[-a-z0-9]+$/).optional(),order:z.number().int().default(0)}).strict().parse(req.body);const slug=body.slug||body.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');if(!slug)throw new HttpError(400,'Category name must produce a valid slug');const category=await EventCategory.create({...body,slug});await recordAudit({adminId:req.admin._id,action:'category_created',targetType:'EventCategory',targetId:category.id,changedFields:['name','slug','order']});output(res,category,201);}));
router.patch('/events/categories/reorder',asyncRoute(async(req,res)=>{const {items}=z.object({items:z.array(z.object({id:z.string(),order:z.number().int()}).strict()).min(1)}).strict().parse(req.body);const ids=items.map(x=>x.id);if(new Set(ids).size!==ids.length||ids.some(x=>!x.match(/^[a-f\d]{24}$/i)))throw new HttpError(400,'Items need unique category IDs and integer orders');const count=await EventCategory.countDocuments({_id:{$in:ids}});if(count!==ids.length)throw new HttpError(404,'One or more categories were not found');await EventCategory.bulkWrite(items.map(item=>({updateOne:{filter:{_id:item.id},update:{$set:{order:item.order}}}})));await recordAudit({adminId:req.admin._id,action:'categories_reordered',targetType:'EventCategory',targetId:'bulk',changedFields:['order']});output(res,{updated:items.length});}));
router.patch('/events/categories/:id',asyncRoute(async(req,res)=>{const body=z.object({name:z.string().trim().min(1).max(100).optional(),slug:z.string().regex(/^[-a-z0-9]+$/).optional(),order:z.number().int().optional()}).strict().refine(v=>Object.keys(v).length>0).parse(req.body);const category=await EventCategory.findByIdAndUpdate(req.params.id,{$set:body},{new:true,runValidators:true});if(!category)throw new HttpError(404,'Category not found');await recordAudit({adminId:req.admin._id,action:'category_updated',targetType:'EventCategory',targetId:category.id,changedFields:Object.keys(body)});output(res,category);}));
router.delete('/events/categories/:id',asyncRoute(async(req,res)=>{const category=await EventCategory.findById(req.params.id);if(!category)throw new HttpError(404,'Category not found');const used=await Event.find({$or:[{'draft.categoryId':category._id},{'published.categoryId':category._id}]}).select('_id slug status').lean();if(used.length)throw new HttpError(409,'Category is used by events',{usedBy:used.map(e=>({id:String(e._id),slug:e.slug,status:e.status}))});await category.deleteOne();await recordAudit({adminId:req.admin._id,action:'category_deleted',targetType:'EventCategory',targetId:category.id,changedFields:['deleted']});output(res,{id:category.id});}));

router.patch('/:kind/reorder',asyncRoute(async(req,res)=>{const {items}=z.object({items:z.array(z.object({id:z.string(),order:z.number().int()}).strict()).min(1)}).strict().parse(req.body);output(res,await reorder(kind(req),items,req));}));
router.get('/:kind',asyncRoute(async(req,res)=>{const q=pageQuery.parse(req.query);output(res,await listContent(kind(req),q));}));
router.post('/:kind',asyncRoute(async(req,res)=>{const data=itemSchema.parse(req.body);output(res,await createContent(kind(req),data,req),201);}));
router.get('/:kind/:id/preview',asyncRoute(async(req,res)=>output(res,await preview(kind(req),req.params.id))));
router.post('/:kind/:id/publish',asyncRoute(async(req,res)=>output(res,await publish(kind(req),req.params.id,req))));
router.post('/:kind/:id/discard',asyncRoute(async(req,res)=>output(res,await discard(kind(req),req.params.id,req))));
router.post('/:kind/:id/archive',asyncRoute(async(req,res)=>output(res,await archive(kind(req),req.params.id,req))));
router.get('/:kind/:id',asyncRoute(async(req,res)=>output(res,serializeContent(await getContent(req.params.id,kind(req))))));
router.put('/:kind/:id',asyncRoute(async(req,res)=>output(res,await saveDraft(kind(req),req.params.id,updateSchema.parse(req.body),req))));
router.delete('/:kind/:id',asyncRoute(async(req,res)=>output(res,await deleteContent(kind(req),req.params.id,req))));
export default router;
