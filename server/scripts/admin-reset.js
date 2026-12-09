import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { loadEnv } from '../src/config/env.js';
import { AdminUser } from '../src/models/index.js';
const env=loadEnv();
const [emailArg=env.FIRST_ADMIN_EMAIL,nameArg=env.FIRST_ADMIN_NAME,passwordArg]=process.argv.slice(2);
const password=passwordArg||env.FIRST_ADMIN_PASSWORD;
if(password.length<12) throw new Error('Password must contain at least 12 characters');
await mongoose.connect(env.MONGODB_URI);
try {
  const passwordHash=await bcrypt.hash(password,12);
  await AdminUser.updateOne({email:emailArg.toLowerCase()},{ $set:{name:nameArg,active:true,passwordHash},$setOnInsert:{email:emailArg.toLowerCase()}},{upsert:true});
  console.log(`Admin ${emailArg.toLowerCase()} created or reactivated with a reset password.`);
} finally { await mongoose.disconnect(); }
