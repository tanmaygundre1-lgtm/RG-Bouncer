import express from 'express';
import compression from 'compression';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuthRouter } from './routes/auth.js';
import { createPublicRouter } from './routes/public.js';
import adminContentRouter from './routes/admin-content.js';
import adminMediaRouter from './routes/admin-media.js';
import adminSystemRouter from './routes/admin-system.js';
import adminLeadsRouter from './routes/admin-leads.js';
import { requireAdmin,requireCsrfForMutation } from './middleware/auth.js';
import { loadEnv } from './config/env.js';
import { HttpError } from './utils/httpError.js';
import { publicRobots, servePublicDocument, sitemapXml } from './services/publicSeo.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createInFlightLimit, enforceAbsoluteSessionLifetime, limitQueryString, requireJsonForApi, setCacheControl } from './middleware/requestGuards.js';
function canonicalRedirect(env) {
  return (req,res,next)=>{
    if(env.NODE_ENV!=='production'||!['GET','HEAD'].includes(req.method))return next();
    if(/^\/(?:api|admin)(?:\/|$)/i.test(req.path))return next();
    const site=new URL(env.PUBLIC_SITE_URL),pathname=req.path;
    const hashedAsset=pathname.startsWith('/assets/');
    const nonCanonicalPath=!hashedAsset&&((pathname!=='/'&&pathname.endsWith('/'))||/[A-Z]/.test(pathname));
    if(req.get('host')?.toLowerCase()===site.host.toLowerCase()&&!nonCanonicalPath)return next();
    const target=new URL(req.originalUrl,site);
    target.pathname=hashedAsset?pathname:pathname.toLowerCase().replace(/\/+$/,'')||'/';
    return res.redirect(301,target.toString());
  };
}
function setHashedAssetCacheHeaders(res,path) {
  if(/\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(path.replace(/\\/g,'/')))res.setHeader('Cache-Control','public, max-age=31536000, immutable');
}
export function createApp({ env=loadEnv(), store, authOptions, mediaProvider, leadOptions, documentHtml, rateLimitOptions } = {}) {
  const app=express(); app.set('trust proxy',env.TRUST_PROXY_HOPS ?? (env.NODE_ENV==='production'?1:0));
  const rateLimiters=createRateLimiters(rateLimitOptions);
  app.locals.env=env;if(mediaProvider)app.locals.mediaProvider=mediaProvider;
  app.use(compression());
  app.use(helmet({crossOriginEmbedderPolicy:false,contentSecurityPolicy:{directives:{defaultSrc:["'self'"],baseUri:["'self'"],fontSrc:["'self'",'https://fonts.gstatic.com','data:'],styleSrc:["'self'","'unsafe-inline'",'https://fonts.googleapis.com'],imgSrc:["'self'",'data:','blob:','https://res.cloudinary.com','https://*.cloudinary.com'],scriptSrc:["'self'",'https://challenges.cloudflare.com'],connectSrc:["'self'",'https://api.cloudinary.com','https://res.cloudinary.com','https://challenges.cloudflare.com'],frameSrc:["'self'",'https://www.google.com','https://maps.google.com','https://www.youtube-nocookie.com','https://player.vimeo.com','https://challenges.cloudflare.com'],objectSrc:["'none'"],formAction:["'self'"],frameAncestors:["'none'"],upgradeInsecureRequests:env.NODE_ENV==='production'?[]:null}}}));
  app.use(cors({origin:new URL(env.PUBLIC_SITE_URL).origin,credentials:true}));
  app.use('/api/v1/public',setCacheControl('public, max-age=60',['GET']));
  app.use('/api/v1/admin',setCacheControl('no-store'));
  app.use(createInFlightLimit(200));
  app.use(limitQueryString(1000));
  app.use(express.json({limit:'32kb',type:req=>/^application\/(?:json|[\w.-]+\+json)(?:\s*;|$)/i.test(req.headers['content-type']||'')}));
  app.use(requireJsonForApi);
  const sessionStore=store||MongoStore.create({mongoUrl:env.MONGODB_URI, collectionName:'sessions',ttl:Math.floor(env.SESSION_MAX_AGE_MS/1000)});
  app.locals.sessionStore=sessionStore;
  app.use(session({name:'rg.sid',secret:env.SESSION_SECRET,resave:false,saveUninitialized:false,rolling:true,store:sessionStore,cookie:{httpOnly:true,sameSite:'lax',secure:env.NODE_ENV==='production',maxAge:env.SESSION_MAX_AGE_MS}}));
  app.use('/api/v1/public',rateLimiters.publicGet);
  app.use('/api/v1/admin',enforceAbsoluteSessionLifetime,rateLimiters.admin);
  app.get('/api/v1/health',(_req,res)=>res.json({status:'ok'}));
  app.get('/api/v1/health/ready',async(_req,res)=>{try{if(!mongoose.connection.db)throw new Error('MongoDB is not connected');await mongoose.connection.db.admin().ping();res.json({status:'ready'});}catch{res.status(503).json({status:'not_ready'});}});
  app.use('/api/v1/public',createPublicRouter({ ...leadOptions, rateLimiters }));
  app.use('/api/v1/admin/auth',createAuthRouter({ ...authOptions, rateLimiters, publicSiteUrl:env.PUBLIC_SITE_URL }));
  app.use('/api/v1/admin',requireAdmin,requireCsrfForMutation);
  app.use('/api/v1/admin',adminSystemRouter);
  app.use('/api/v1/admin',adminLeadsRouter);
  app.use('/api/v1/admin/media',adminMediaRouter);
  app.use('/api/v1/admin',adminContentRouter);

  app.use(canonicalRedirect(env));
  const publicDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public');
  if(env.NODE_ENV==='production') {
    const clientDist=resolve(dirname(fileURLToPath(import.meta.url)),'../../client/dist');
    app.get('/sitemap.xml',async(_req,res,next)=>{try{res.type('application/xml').send(await sitemapXml(env.PUBLIC_SITE_URL));}catch(error){next(error);}});
    app.get('/robots.txt',async(_req,res,next)=>{try{res.type('text/plain').send(await publicRobots(env.PUBLIC_SITE_URL));}catch(error){next(error);}});
    app.use(express.static(clientDist,{index:false,setHeaders:setHashedAssetCacheHeaders}));
    app.get('*',async(req,res,next)=>{try{const {readFile}=await import('node:fs/promises');await servePublicDocument(req,res,{siteUrl:env.PUBLIC_SITE_URL,html:documentHtml??await readFile(resolve(clientDist,'index.html'),'utf8')});}catch(error){next(error);}});
  } else {
    app.use(express.static(publicDir, { index: false, setHeaders:setHashedAssetCacheHeaders }));
    app.get('*', async (req, res, next) => {
      try {
        const { readFile } = await import('node:fs/promises');
        await servePublicDocument(req, res, {
          siteUrl: env.PUBLIC_SITE_URL,
          html: documentHtml ?? await readFile(resolve(publicDir, 'index.html'), 'utf8'),
        });
      } catch (error) {
        next(error);
      }
    });
  }
  app.use((err,_req,res,_next)=>{
    const expected=err instanceof HttpError||err?.name==='ZodError';
    const status=expected?err instanceof HttpError?err.status:400:err?.code===11000?409:err?.name==='ValidationError'||err?.name==='CastError'?400:Number.isInteger(err?.status)?err.status:500;
    if(env.NODE_ENV!=='production'&&status>=500)console.error(err);
    let message=status===500?'Internal server error':err.message;
    if(env.NODE_ENV==='production'&&!expected){if(status===409)message='Conflict';else if(status===400)message='Invalid request';else if(status>=500)message='Internal server error';else message='Request failed';}
    const body={error:message};if(err instanceof HttpError&&err.details)body.details=err.details;if(err?.name==='ZodError'&&err.issues)body.details=err.issues.map(issue=>({field:issue.path.join('.'),message:issue.message}));res.status(status).json(body);
  });
  return app;
}
