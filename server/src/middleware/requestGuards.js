import { HttpError } from '../utils/httpError.js';

export function createInFlightLimit(maximum = 200) {
  let active = 0;
  return (req, res, next) => {
    if (active >= maximum) return next(new HttpError(503, 'Server is busy'));
    active++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      active--;
    };
    res.once('finish', release);
    res.once('close', release);
    next();
  };
}

export function requireJsonForApi(req, res, next) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method) || !req.path.startsWith('/api/v1/')) return next();
  const contentLength = Number(req.get('content-length') || 0);
  const hasBody = contentLength > 0 || Boolean(req.get('transfer-encoding'));
  if (!hasBody) return next();
  if (req.method === 'POST' && req.path === '/api/v1/admin/media' && req.is('multipart/form-data')) return next();
  const contentType = req.get('content-type') || '';
  if (/^application\/(?:json|[\w.-]+\+json)(?:\s*;|$)/i.test(contentType)) return next();
  return res.status(415).json({ error: 'Content-Type must be application/json' });
}

export function limitQueryString(maximum = 1000) {
  return (req, res, next) => {
    const query = req.originalUrl.split('?', 2)[1] || '';
    if (query.length > maximum) return next(new HttpError(400, 'Query string is too long'));
    next();
  };
}

export function createSemaphore(maximum = 2) {
  let active = 0;
  return (req, res, next) => {
    if (active >= maximum) return res.status(503).json({ error: 'Server is busy' });
    active++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      active--;
    };
    res.once('finish', release);
    res.once('close', release);
    next();
  };
}

export function setCacheControl(value, methods) {
  return (_req, res, next) => {
    if (!methods || methods.includes(_req.method)) res.set('Cache-Control', value);
    next();
  };
}

export function enforceAbsoluteSessionLifetime(req, res, next) {
  const expiresAt = req.session?.absoluteExpiresAt;
  if (!req.session?.adminId) return next();
  if (expiresAt && Date.now() < expiresAt) return next();
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('rg.sid');
    res.status(401).json({ error: 'Authentication required' });
  });
}
