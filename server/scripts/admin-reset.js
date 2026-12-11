import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { loadEnv } from '../src/config/env.js';
import { AdminUser } from '../src/models/index.js';
const env=loadEnv();
const [emailArg=env.FIRST_ADMIN_EMAIL,nameArg=env.FIRST_ADMIN_NAME,passwordArg]=process.argv.slice(2);
const password=passwordArg||env.FIRST_ADMIN_PASSWORD;
if(!emailArg||!nameArg||!password)throw new Error('Provide an email, name and password, or set all FIRST_ADMIN_* environment variables');
if(password.length<12) throw new Error('Password must contain at least 12 characters');
await mongoose.connect(env.MONGODB_URI);
try {
  const passwordHash=await bcrypt.hash(password,12);
  await AdminUser.updateOne({email:emailArg.toLowerCase()},{ $set:{name:nameArg,active:true,passwordHash},$setOnInsert:{email:emailArg.toLowerCase()}},{upsert:true});
  const admin=await AdminUser.findOne({email:emailArg.toLowerCase()}).select('+sessionIds');
  const sessionIds=new Set(admin.sessionIds||[]);const sessionCollection=mongoose.connection.db.collection('sessions');
  for(const row of await sessionCollection.find({}).project({_id:1,session:1}).toArray()){let data=row.session;try{if(typeof data==='string')data=JSON.parse(data);}catch{continue;}if(String(data?.adminId||'')===String(admin._id))sessionIds.add(String(row._id));}
  if(sessionIds.size)await sessionCollection.deleteMany({_id:{$in:[...sessionIds]}});
  await AdminUser.updateOne({_id:admin._id},{$set:{sessionIds:[]}});
  console.log(`Admin ${emailArg.toLowerCase()} created or reactivated with a reset password.`);
} finally { await mongoose.disconnect(); }
