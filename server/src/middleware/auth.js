import crypto from 'node:crypto';
export const csrfToken = () => crypto.randomBytes(32).toString('hex');
export function requireAdmin(req,res,next) { if (!req.session?.adminId) return res.status(401).json({ error:'Authentication required' }); next(); }
export function requireCsrf(req,res,next) { const sent=req.get('x-csrf-token'); const expected=req.session?.csrfToken; if (!sent || !expected) return res.status(403).json({error:'Invalid CSRF token'}); const sentBuffer=Buffer.from(sent); const expectedBuffer=Buffer.from(expected); if(sentBuffer.length!==expectedBuffer.length || !crypto.timingSafeEqual(sentBuffer,expectedBuffer)) return res.status(403).json({error:'Invalid CSRF token'}); next(); }
