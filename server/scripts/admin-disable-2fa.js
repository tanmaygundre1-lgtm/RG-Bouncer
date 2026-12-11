import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { AdminUser } from '../src/models/index.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email || process.argv.length > 3) throw new Error('Provide exactly one admin email');

const env = loadEnv();
await mongoose.connect(env.MONGODB_URI);
try {
  const result = await AdminUser.updateOne(
    { email, totpEnabled: true },
    { $set: { totpEnabled: false, totpSecretEncrypted: null, recoveryCodeHashes: [], totpLastUsedStep: -1 } }
  );
  if (!result.matchedCount) throw new Error('No enabled admin account matched');
  console.log('Two-factor sign-in disabled for the requested admin account.');
} finally {
  await mongoose.disconnect();
}
