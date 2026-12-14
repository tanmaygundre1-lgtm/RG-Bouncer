import { Router } from 'express';
import { z } from 'zod';
import { homepageData,publicPage,publicServices,publicLandingPages,publicEvents,publicTraining,publicTeam,publicFaqs,publicSettings } from '../services/mediaReferences.js';
import { Lead, nextLeadNumber, Service } from '../models/index.js';
import { asyncRoute } from '../utils/httpError.js';
import { HttpError } from '../utils/httpError.js';
import { sendLeadAlert } from '../services/leadMailer.js';
import { verifyTurnstileToken } from '../services/turnstile.js';

const submissionSchema=z.object({name:z.string().trim().min(1).max(120),phone:z.string().trim().min(8).max(40).refine(value=>{const normalized=value.replace(/[\s().-]/g,'');return /^(?:[6-9]\d{9}|\+[1-9]\d{7,14})$/.test(normalized);},'Enter a valid Indian mobile or international phone number'),serviceId:z.string().regex(/^[a-f\d]{24}$/i),location:z.string().trim().min(1).max(250),details:z.string().trim().max(4000).default(''),source:z.enum(['home_form','quote_page','contact_page']),channel:z.enum(['form','whatsapp']),website:z.string().max(500).optional(),turnstileToken:z.string().max(2048).optional()}).strict();
export function createPublicRouter({emailSender=sendLeadAlert,logger=console,rateLimiters,turnstileVerifier=verifyTurnstileToken}={}) {
const router=Router();
router.post('/leads',rateLimiters?.lead||((_req,_res,next)=>next()),asyncRoute(async(req,res)=>{
  const origin=req.get('origin');
  let expected;try{expected=new URL(req.app.locals.env.PUBLIC_SITE_URL).origin;}catch{throw new HttpError(500,'Server configuration error');}
  if(!origin||origin!==expected)throw new HttpError(403,'Request origin is not allowed');
  const input=submissionSchema.parse(req.body);
  if(input.website?.trim())return res.status(201).json({message:'Your enquiry has been received.'});
  if(input.channel==='form'&&!await turnstileVerifier(input.turnstileToken,{env:req.app.locals.env,remoteIp:req.ip}))throw new HttpError(400,'Verification failed');
  const service=await Service.findOne({_id:input.serviceId,status:'Published'}).select('published.title').maxTimeMS(5000).lean();
  if(!service)throw new HttpError(400,'Choose a currently published service');
  const lead=await Lead.create({leadNumber:await nextLeadNumber(),name:input.name,phone:input.phone,serviceId:service._id,serviceName:service.published.title,location:input.location,details:input.details,status:'New',source:input.source,channel:input.channel});
  res.status(201).json({message:'Your enquiry has been received.',leadNumber:lead.leadNumber});
  Promise.resolve().then(()=>emailSender({lead})).catch(error=>logger.error?.('Lead alert email failed',{leadNumber:lead.leadNumber,errorCode:error?.code||error?.name||'mail_error'}));
}));
router.get('/homepage',asyncRoute(async(_req,res)=>res.json(await homepageData())));
router.get('/pages/:slug',asyncRoute(async(req,res)=>{const page=await publicPage(req.params.slug);if(!page)return res.status(404).json({error:'Page not found'});res.json(page);}));
router.get('/settings',asyncRoute(async(req,res)=>{const data=await publicSettings();if(!data)return res.status(404).json({error:'Settings not found'});res.json({...data,turnstileSiteKey:req.app.locals.env.TURNSTILE_SITE_KEY||''});}));
router.get('/services',asyncRoute(async(_req,res)=>res.json(await publicServices())));
router.get('/services/:slug',asyncRoute(async(req,res)=>{const data=await publicServices(req.params.slug);if(!data)return res.status(404).json({error:'Service not found'});res.json(data);}));
router.get('/landing',asyncRoute(async(_req,res)=>res.json(await publicLandingPages())));
router.get('/landing/:slug',asyncRoute(async(req,res)=>{const data=await publicLandingPages(req.params.slug);if(!data)return res.status(404).json({error:'Landing page not found'});res.json(data);}));
router.get('/events',asyncRoute(async(req,res)=>{const {page,limit}=z.object({page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(50).default(12)}).parse(req.query);res.json(await publicEvents(undefined,{page,limit}));}));
router.get('/events/:slug',asyncRoute(async(req,res)=>{const data=await publicEvents(req.params.slug);if(!data)return res.status(404).json({error:'Event not found'});res.json(data);}));
router.get('/training',asyncRoute(async(_req,res)=>res.json(await publicTraining())));
router.get('/team',asyncRoute(async(_req,res)=>res.json(await publicTeam())));
router.get('/faqs',asyncRoute(async(_req,res)=>res.json(await publicFaqs())));
return router;
}
const router=createPublicRouter();
export default router;
