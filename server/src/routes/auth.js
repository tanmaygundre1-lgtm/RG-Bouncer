import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { AdminUser } from '../models/index.js';
import { csrfToken, requireAdmin, requireCsrf } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';

export function createAuthRouter({ windowMs=15*60*1000, maxAttempts=5, now=Date.now, publicSiteUrl=process.env.PUBLIC_SITE_URL } = {}) {
  const router=Router(); const attempts=new Map();
  const credentialsSchema=z.object({email:z.string().email().max(254),password:z.string().min(1).max(128)});
  const checkOrigin=(req,res,next)=>{try{if(req.get('origin')!==new URL(publicSiteUrl).origin)return res.status(403).json({error:'Invalid origin'});next();}catch(error){next(error);}};
  const rate=(req,res,next)=>{ const key=req.ip; const row=attempts.get(key); if(row && row.until>now() && row.count>=maxAttempts) { recordAudit({action:'login_failed',metadata:{ip:req.ip,reason:'rate_limited'}}).then(()=>res.status(429).json({error:'Too many failed login attempts'})).catch(next); return; } if(row && row.until<=now()) attempts.delete(key); next(); };
  router.post('/login',checkOrigin,rate,async(req,res,next)=>{
    try {
      const credentials=credentialsSchema.safeParse(req.body);
      const email=credentials.success?credentials.data.email.trim().toLowerCase():''; const password=credentials.success?credentials.data.password:'';
      const admin=await AdminUser.findOne({email}).select('+passwordHash');
      if(!admin || !admin.active || !(await bcrypt.compare(password,admin.passwordHash))) {
        const current=attempts.get(req.ip); if(!current || current.until<=now()) attempts.set(req.ip,{count:1,until:now()+windowMs}); else current.count++;
        await recordAudit({adminId:admin?._id||null,action:'login_failed',targetId:admin?._id||'',metadata:{ip:req.ip}});
        return res.status(401).json({error:'Invalid email or password'});
      }
      attempts.delete(req.ip);
      req.session.regenerate(err=>{ if(err)return next(err); req.session.adminId=String(admin._id); req.session.csrfToken=csrfToken(); req.session.save(async sessionError=>{if(sessionError)return next(sessionError);try{const active=await AdminUser.updateOne({_id:admin._id,active:true},{$set:{lastLogin:new Date()},$addToSet:{sessionIds:req.sessionID}});if(!active.matchedCount){req.session.destroy(()=>res.status(401).json({error:'Invalid email or password'}));return;}await recordAudit({adminId:admin._id,action:'login',targetId:admin._id});res.json({admin:{id:admin.id,name:admin.name,email:admin.email},csrfToken:req.session.csrfToken});}catch(saveError){req.session.destroy(()=>next(saveError));}}); });
    } catch(error){ next(error); }
  });
  router.get('/me',requireAdmin,async(req,res,next)=>{ try { const admin=await AdminUser.findOne({_id:req.session.adminId,active:true}); if(!admin){req.session.destroy(()=>{});return res.status(401).json({error:'Authentication required'});} req.session.csrfToken ||= csrfToken(); res.json({admin:{id:admin.id,name:admin.name,email:admin.email},csrfToken:req.session.csrfToken}); }catch(e){next(e);} });
  router.post('/logout',requireAdmin,requireCsrf,async(req,res,next)=>{ const adminId=req.session.adminId; try { await Promise.all([recordAudit({adminId,action:'logout',targetId:adminId}),AdminUser.updateOne({_id:adminId},{$pull:{sessionIds:req.sessionID}})]); req.session.destroy(err=>{if(err)return next(err);res.clearCookie('rg.sid');res.status(204).end();}); }catch(e){next(e);} });
  return router;
}
