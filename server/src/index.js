import http from 'node:http';
import mongoose from 'mongoose';
import { loadEnv } from './config/env.js';
import { createApp } from './app.js';

const env=loadEnv();
await mongoose.connect(env.MONGODB_URI,{serverSelectionTimeoutMS:5000,socketTimeoutMS:30000});
const app=createApp({env});
const server=http.createServer(app);
server.headersTimeout=15000;
server.requestTimeout=30000;
server.keepAliveTimeout=65000;
server.listen(env.PORT,()=>console.log(`API listening on ${env.PORT}`));

let shuttingDown=false;
function shutdown(signal){
  if(shuttingDown)return;
  shuttingDown=true;
  console.log(`Received ${signal}; shutting down`);
  const timeout=setTimeout(()=>{
    server.closeAllConnections?.();
    void mongoose.disconnect();
    console.error('Graceful shutdown timed out');
    process.exit(1);
  },10000);
  timeout.unref();
  server.close(async error=>{
    try{
      await mongoose.disconnect();
      clearTimeout(timeout);
      if(error){console.error('Graceful shutdown failed');process.exit(1);}
      process.exit(0);
    }catch{
      clearTimeout(timeout);
      console.error('Graceful shutdown failed');
      process.exit(1);
    }
  });
  server.closeIdleConnections?.();
}

process.on('SIGTERM',()=>shutdown('SIGTERM'));
process.on('SIGINT',()=>shutdown('SIGINT'));
process.on('unhandledRejection',()=>{
  console.error('Unhandled promise rejection');
  process.exit(1);
});
