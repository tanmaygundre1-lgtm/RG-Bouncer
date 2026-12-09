import crypto from 'node:crypto';
import { AdminUser } from '../models/index.js';
export const csrfToken = () => crypto.randomBytes(32).toString('hex');
export async function requireAdmin(req,res,next) {
  if (!req.session?.adminId) return res.status(401).json({error:'Authentication required'});
  try {
    const admin=await AdminUser.findOne({_id:req.session.adminId,active:true});
    if(!admin){req.session.destroy(()=>{});return res.status(401).json({error:'Authentication required'});}
    req.admin=admin; next();
  } catch(error){next(error);}
}
export function requireCsrf(req,res,next) { const sent=req.get('x-csrf-token'); const expected=req.session?.csrfToken; if (!sent || !expected) return res.status(403).json({error:'Invalid CSRF token'}); const sentBuffer=Buffer.from(sent); const expectedBuffer=Buffer.from(expected); if(sentBuffer.length!==expectedBuffer.length || !crypto.timingSafeEqual(sentBuffer,expectedBuffer)) return res.status(403).json({error:'Invalid CSRF token'}); next(); }
export function requireCsrfForMutation(req,res,next){if(['GET','HEAD','OPTIONS'].includes(req.method))return next();return requireCsrf(req,res,next);}
