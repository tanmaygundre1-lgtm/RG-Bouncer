import dotenv from 'dotenv';
import { z } from 'zod';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env') });

const schema = z.object({
  NODE_ENV: z.enum(['development','test','production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  SESSION_MAX_AGE_MS: z.coerce.number().int().positive().default(28800000),
  PUBLIC_SITE_URL: z.string().url(),
  CLOUDINARY_CLOUD_NAME: z.string().default(''), CLOUDINARY_API_KEY: z.string().default(''), CLOUDINARY_API_SECRET: z.string().default(''),
  SMTP_HOST: z.string().default(''), SMTP_PORT: z.coerce.number().int().positive().default(587), SMTP_SECURE: z.string().default('false'), SMTP_USER: z.string().default(''), SMTP_PASS: z.string().default(''), SMTP_FROM: z.string().default(''),
  FIRST_ADMIN_NAME: z.string().min(1), FIRST_ADMIN_EMAIL: z.string().email(), FIRST_ADMIN_PASSWORD: z.string().min(12)
});
export function loadEnv(source = process.env) {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid environment configuration: ${result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  return result.data;
}
