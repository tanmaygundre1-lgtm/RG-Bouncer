import { beforeAll,afterAll,beforeEach,inject } from 'vitest';
import mongoose from 'mongoose';

process.env.NODE_ENV='test';
process.env.SESSION_SECRET='test-secret-that-is-long-enough-for-validation';
process.env.PUBLIC_SITE_URL='http://localhost:5173';
process.env.MONGODB_URI=inject('mongoUri');

beforeAll(async()=>{await mongoose.connect(process.env.MONGODB_URI);});
beforeEach(async()=>{for(const collection of Object.values(mongoose.connection.collections))await collection.deleteMany({});});
afterAll(async()=>{await mongoose.disconnect();});
