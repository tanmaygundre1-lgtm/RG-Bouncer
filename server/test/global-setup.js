import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

export default async function globalSetup({provide}){
  const command=process.platform==='win32'?'where.exe':'which';
  const located=spawnSync(command,['mongod'],{encoding:'utf8'});
  if(located.status===0)process.env.MONGOMS_SYSTEM_BINARY ||= located.stdout.split(/\r?\n/)[0].trim();
  process.env.MONGOMS_DOWNLOAD_DIR=resolve(process.cwd(),'.cache/mongodb-binaries');
  const mongo=await MongoMemoryServer.create();
  provide('mongoUri',mongo.getUri());
  return async()=>mongo.stop();
}
