import { Router } from 'express';
import { z } from 'zod';
import { homepageData,publicPage,publicServices,publicEvents,publicTraining,publicTeam,publicFaqs,publicSettings } from '../services/mediaReferences.js';
import { Lead, nextLeadNumber, Service } from '../models/index.js';
import { asyncRoute } from '../utils/httpError.js';
import { HttpError } from '../utils/httpError.js';
import { sendLeadAlert } from '../services/leadMailer.js';

const submissionSchema=z.object({name:z.string().trim().min(1).max(120),phone:z.string().trim().min(8).max(40).refine(value=>{const normalized=value.replace(/[\s().-]/g,'');return /^(?:[6-9]\d{9}|\+[1-9]\d{7,14})$/.test(normalized);},'Enter a valid Indian mobile or international phone number'),serviceId:z.string().regex(/^[a-f\d]{24}$/i),location:z.string().trim().min(1).max(250),details:z.string().trim().max(4000).default(''),source:z.enum(['home_form','quote_page','contact_page']),channel:z.enum(['form','whatsapp']),website:z.string().max(500).optional()}).strict();
const windows=new Map();
export function resetLeadLimits(){windows.clear();}
export function createPublicRouter({emailSender=sendLeadAlert,logger=console,now=Date.now}={}) {
const router=Router();
router.post('/leads',asyncRoute(async(req,res)=>{
  const origin=req.get('origin');
  let expected;try{expected=new URL(req.app.locals.env.PUBLIC_SITE_URL).origin;}catch{throw new HttpError(500,'Server configuration error');}
  if(!origin||origin!==expected)throw new HttpError(403,'Request origin is not allowed');
  const input=submissionSchema.parse(req.body);
  if(input.website?.trim())return res.status(201).json({message:'Your enquiry has been received.'});
  const service=await Service.findOne({_id:input.serviceId,status:'Published'}).select('published.title').lean();
  if(!service)throw new HttpError(400,'Choose a currently published service');
  const ip=req.ip||req.socket.remoteAddress||'unknown',key=`${ip}:${input.channel}`,time=now(),window=windows.get(key);
  const active=window&&time-window.start<15*60*1000?window:{start:time,count:0};
  const maximum=input.channel==='form'?5:15;
  if(active.count>=maximum){windows.set(key,active);throw new HttpError(429,'Submission limit reached');}
  active.count++;windows.set(key,active);
  const lead=await Lead.create({leadNumber:await nextLeadNumber(),name:input.name,phone:input.phone,serviceId:service._id,serviceName:service.published.title,location:input.location,details:input.details,status:'New',source:input.source,channel:input.channel});
  res.status(201).json({message:'Your enquiry has been received.',leadNumber:lead.leadNumber});
  Promise.resolve().then(()=>emailSender({lead})).catch(error=>logger.error?.('Lead alert email failed',{leadNumber:lead.leadNumber,errorCode:error?.code||error?.name||'mail_error'}));
}));
router.get('/homepage',asyncRoute(async(_req,res)=>res.json(await homepageData())));
router.get('/pages/:slug',asyncRoute(async(req,res)=>{const page=await publicPage(req.params.slug);if(!page)return res.status(404).json({error:'Page not found'});res.json(page);}));
router.get('/settings',asyncRoute(async(_req,res)=>{const data=await publicSettings();if(!data)return res.status(404).json({error:'Settings not found'});res.json(data);}));
router.get('/services',asyncRoute(async(_req,res)=>res.json(await publicServices())));
router.get('/services/:slug',asyncRoute(async(req,res)=>{const data=await publicServices(req.params.slug);if(!data)return res.status(404).json({error:'Service not found'});res.json(data);}));
router.get('/events',asyncRoute(async(_req,res)=>res.json(await publicEvents())));
router.get('/events/:slug',asyncRoute(async(req,res)=>{const data=await publicEvents(req.params.slug);if(!data)return res.status(404).json({error:'Event not found'});res.json(data);}));
router.get('/training',asyncRoute(async(_req,res)=>res.json(await publicTraining())));
router.get('/team',asyncRoute(async(_req,res)=>res.json(await publicTeam())));
router.get('/faqs',asyncRoute(async(_req,res)=>res.json(await publicFaqs())));
return router;
}
const router=createPublicRouter();
export default router;
