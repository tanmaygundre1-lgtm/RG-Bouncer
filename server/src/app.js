import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cors from 'cors';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuthRouter } from './routes/auth.js';
import { loadEnv } from './config/env.js';

export function createApp({ env=loadEnv(), store, authOptions } = {}) {
  const app=express(); app.set('trust proxy',env.NODE_ENV==='production'?1:false);
  app.use(cors({origin:new URL(env.PUBLIC_SITE_URL).origin,credentials:true})); app.use(express.json({limit:'32kb'}));
  app.use(session({name:'rg.sid',secret:env.SESSION_SECRET,resave:false,saveUninitialized:false,rolling:true,store:store||MongoStore.create({mongoUrl:env.MONGODB_URI, collectionName:'sessions',ttl:Math.floor(env.SESSION_MAX_AGE_MS/1000)}),cookie:{httpOnly:true,sameSite:'lax',secure:env.NODE_ENV==='production',maxAge:env.SESSION_MAX_AGE_MS}}));
  app.get('/api/v1/health',(_req,res)=>res.json({status:'ok'}));
  app.use('/api/v1/admin/auth',createAuthRouter({ ...authOptions, publicSiteUrl:env.PUBLIC_SITE_URL }));
  if(env.NODE_ENV==='production') app.use(express.static(resolve(dirname(fileURLToPath(import.meta.url)),'../../client/dist')));
  app.use((err,_req,res,_next)=>{ if(env.NODE_ENV!=='production') console.error(err); res.status(500).json({error:'Internal server error'}); });
  return app;
}
