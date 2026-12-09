import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AdminUser, Lead } from '../models/index.js';
import { recordAudit } from '../services/audit.js';
import { asyncRoute, HttpError } from '../utils/httpError.js';

const router=Router();
const statuses=['New','Contacted','Qualified','Quoted','Converted','Closed','Spam'];
const querySchema=z.object({page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(20),search:z.string().trim().max(100).optional(),status:z.enum(statuses).optional(),channel:z.enum(['form','whatsapp']).optional(),source:z.enum(['home_form','quote_page','contact_page']).optional(),assignedTo:z.string().optional(),from:z.string().optional(),to:z.string().optional()});
const updateSchema=z.object({status:z.enum(statuses).optional(),assignedTo:z.string().regex(/^[a-f\d]{24}$/i).nullable().optional()}).strict().refine(value=>Object.keys(value).length>0);
const noteSchema=z.object({text:z.string().trim().min(1).max(4000)}).strict();
function filters(raw){
  const args=querySchema.parse(raw),filter={};
  for(const key of ['status','channel','source'])if(args[key])filter[key]=args[key];
  if(args.assignedTo){if(args.assignedTo==='unassigned')filter.assignedTo=null;else if(!mongoose.isValidObjectId(args.assignedTo))throw new HttpError(400,'Invalid assignee');else filter.assignedTo=args.assignedTo;}
  if(args.search){const escaped=args.search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$or=['leadNumber','name','phone','serviceName','location'].map(field=>({[field]:{$regex:escaped,$options:'i'}}));}
  if(args.from||args.to){filter.createdAt={};if(args.from){filter.createdAt.$gte=new Date(args.from);if(Number.isNaN(filter.createdAt.$gte.getTime()))throw new HttpError(400,'Invalid start date');}if(args.to){filter.createdAt.$lte=new Date(args.to);if(Number.isNaN(filter.createdAt.$lte.getTime()))throw new HttpError(400,'Invalid end date');}}
  return {args,filter};
}
export function csvCell(value){let text=String(value??'');if(/^[\s\u0000-\u001f\uFEFF]*[=+\-@]/.test(text))text=`'${text}`;return `"${text.replaceAll('"','""')}"`;}
export function leadsCsv(items){const rows=[['Lead number','Name','Phone','Service','Location','Details','Status','Channel','Source','Assigned to','Received']];for(const lead of items)rows.push([lead.leadNumber,lead.name,lead.phone,lead.serviceName,lead.location,lead.details,lead.status,lead.channel,lead.source,lead.assignedTo?.name||'',lead.createdAt?.toISOString?.()||lead.createdAt]);return rows.map(row=>row.map(csvCell).join(',')).join('\r\n');}
function audit(req,action,targetId,changedFields,metadata={}){return recordAudit({adminId:req.admin._id,action,targetType:'Lead',targetId,changedFields,metadata});}
async function findLead(id){if(!mongoose.isValidObjectId(id))throw new HttpError(404,'Enquiry not found');const lead=await Lead.findById(id).populate('assignedTo','name email').populate('notes.adminId','name email');if(!lead)throw new HttpError(404,'Enquiry not found');return lead;}

router.get('/leads/export',asyncRoute(async(req,res)=>{const {filter}=filters(req.query);const items=await Lead.find(filter).sort({createdAt:-1}).populate('assignedTo','name').lean();await audit(req,'lead_exported','filtered',[],{recordCount:items.length});res.set('Content-Disposition','attachment; filename="enquiries.csv"').type('text/csv; charset=utf-8').send(leadsCsv(items));}));
router.get('/leads',asyncRoute(async(req,res)=>{const {args,filter}=filters(req.query);const [items,total]=await Promise.all([Lead.find(filter).sort({createdAt:-1}).skip((args.page-1)*args.limit).limit(args.limit).select('leadNumber name phone serviceId serviceName location status channel source assignedTo createdAt').populate('assignedTo','name email').lean(),Lead.countDocuments(filter)]);res.json({items,page:args.page,limit:args.limit,total});}));
router.get('/leads/:id',asyncRoute(async(req,res)=>res.json(await findLead(req.params.id))));
router.patch('/leads/:id',asyncRoute(async(req,res)=>{const changes=updateSchema.parse(req.body),lead=await findLead(req.params.id);if(changes.assignedTo!==undefined){const assignee=changes.assignedTo?await AdminUser.findOne({_id:changes.assignedTo,active:true}):null;if(changes.assignedTo&&!assignee)throw new HttpError(400,'Choose an active admin account');lead.assignedTo=assignee?._id||null;}if(changes.status!==undefined)lead.status=changes.status;await lead.save();await audit(req,'lead_updated',lead.leadNumber,Object.keys(changes));res.json(await findLead(lead.id));}));
router.post('/leads/:id/notes',asyncRoute(async(req,res)=>{const {text}=noteSchema.parse(req.body),lead=await findLead(req.params.id);lead.notes.push({text,adminId:req.admin._id,createdAt:new Date()});await lead.save();await audit(req,'lead_note_added',lead.leadNumber,['notes']);res.status(201).json(await findLead(lead.id));}));

export default router;
