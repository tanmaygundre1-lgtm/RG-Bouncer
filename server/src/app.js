import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cors from 'cors';
import helmet from 'helmet';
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

export function createApp({ env=loadEnv(), store, authOptions, mediaProvider, leadOptions, documentHtml } = {}) {
  const app=express(); app.set('trust proxy',env.NODE_ENV==='production'?1:false);
  app.locals.env=env;if(mediaProvider)app.locals.mediaProvider=mediaProvider;
  app.use(helmet({crossOriginEmbedderPolicy:false,contentSecurityPolicy:{directives:{defaultSrc:["'self'"],baseUri:["'self'"],fontSrc:["'self'",'https://fonts.gstatic.com','data:'],styleSrc:["'self'","'unsafe-inline'",'https://fonts.googleapis.com'],imgSrc:["'self'",'data:','blob:','https://res.cloudinary.com','https://*.cloudinary.com'],scriptSrc:["'self'"],connectSrc:["'self'",'https://api.cloudinary.com','https://res.cloudinary.com'],frameSrc:["'self'",'https://www.google.com','https://maps.google.com','https://www.youtube-nocookie.com','https://player.vimeo.com'],objectSrc:["'none'"],formAction:["'self'"],frameAncestors:["'none'"],upgradeInsecureRequests:env.NODE_ENV==='production'?[]:null}}}));
  app.use(cors({origin:new URL(env.PUBLIC_SITE_URL).origin,credentials:true})); app.use(express.json({limit:'32kb'}));
  app.use(session({name:'rg.sid',secret:env.SESSION_SECRET,resave:false,saveUninitialized:false,rolling:true,store:store||MongoStore.create({mongoUrl:env.MONGODB_URI, collectionName:'sessions',ttl:Math.floor(env.SESSION_MAX_AGE_MS/1000)}),cookie:{httpOnly:true,sameSite:'lax',secure:env.NODE_ENV==='production',maxAge:env.SESSION_MAX_AGE_MS}}));
  app.get('/api/v1/health',(_req,res)=>res.json({status:'ok'}));
  app.use('/api/v1/public',createPublicRouter(leadOptions));
  app.use('/api/v1/admin/auth',createAuthRouter({ ...authOptions, publicSiteUrl:env.PUBLIC_SITE_URL }));
  app.use('/api/v1/admin',requireAdmin,requireCsrfForMutation);
  app.use('/api/v1/admin',adminSystemRouter);
  app.use('/api/v1/admin',adminLeadsRouter);
  app.use('/api/v1/admin/media',adminMediaRouter);
  app.use('/api/v1/admin',adminContentRouter);
  if(env.NODE_ENV==='production') {
    const clientDist=resolve(dirname(fileURLToPath(import.meta.url)),'../../client/dist');
    app.get('/sitemap.xml',async(_req,res,next)=>{try{res.type('application/xml').send(await sitemapXml(env.PUBLIC_SITE_URL));}catch(error){next(error);}});
    app.get('/robots.txt',async(_req,res,next)=>{try{res.type('text/plain').send(await publicRobots(env.PUBLIC_SITE_URL));}catch(error){next(error);}});
    app.use(express.static(clientDist,{index:false}));
    app.get('*',async(req,res,next)=>{try{const {readFile}=await import('node:fs/promises');await servePublicDocument(req,res,{siteUrl:env.PUBLIC_SITE_URL,html:documentHtml??await readFile(resolve(clientDist,'index.html'),'utf8')});}catch(error){next(error);}});
  }
  app.use((err,_req,res,_next)=>{const status=err instanceof HttpError?err.status:err?.name==='ZodError'?400:err?.code===11000?409:err?.name==='ValidationError'||err?.name==='CastError'?400:Number.isInteger(err?.status)?err.status:500;if(env.NODE_ENV!=='production'&&status>=500)console.error(err);const body={error:status===500?'Internal server error':err.message};if(err.details)body.details=err.details;if(err.issues)body.details=err.issues.map(issue=>({field:issue.path.join('.'),message:issue.message}));res.status(status).json(body); });
  return app;
}
