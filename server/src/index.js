import mongoose from 'mongoose';
import { loadEnv } from './config/env.js';
import { createApp } from './app.js';
const env=loadEnv();
await mongoose.connect(env.MONGODB_URI);
const app=createApp({env});
app.listen(env.PORT,()=>console.log(`API listening on ${env.PORT}`));
