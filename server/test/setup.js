import { beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
let mongo;
beforeAll(async()=>{mongo=await MongoMemoryServer.create();process.env.MONGODB_URI=mongo.getUri();process.env.NODE_ENV='test';process.env.SESSION_SECRET='test-secret-that-is-long-enough-for-validation';process.env.PUBLIC_SITE_URL='http://localhost:5173';await mongoose.connect(process.env.MONGODB_URI);});
beforeEach(async()=>{for(const collection of Object.values(mongoose.connection.collections)) await collection.deleteMany({});});
afterAll(async()=>{await mongoose.disconnect();await mongo?.stop();});
