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
  SESSION_MAX_AGE_MS: z.coerce.number().int().positive().default(7200000),
  TRUST_PROXY_HOPS: z.preprocess(value => value === '' || value === undefined ? undefined : value, z.coerce.number().int().nonnegative().optional()),
  PUBLIC_SITE_URL: z.string().url(),
  TOTP_ENCRYPTION_KEY: z.string().trim().default('').refine(value => !value || (Buffer.from(value, 'base64').length === 32 && Buffer.from(value, 'base64').toString('base64') === value), 'must be base64-encoded 32-byte key'),
  TURNSTILE_SITE_KEY: z.string().trim().default(''),
  TURNSTILE_SECRET_KEY: z.string().trim().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().default(''), CLOUDINARY_API_KEY: z.string().default(''), CLOUDINARY_API_SECRET: z.string().default(''),
  SMTP_HOST: z.string().default(''), SMTP_PORT: z.coerce.number().int().positive().default(587), SMTP_SECURE: z.string().default('false'), SMTP_USER: z.string().default(''), SMTP_PASS: z.string().default(''), SMTP_FROM: z.string().default(''),
  FIRST_ADMIN_NAME: z.preprocess(value => value === '' ? undefined : value, z.string().min(1).optional()),
  FIRST_ADMIN_EMAIL: z.preprocess(value => value === '' ? undefined : value, z.string().email().optional()),
  FIRST_ADMIN_PASSWORD: z.preprocess(value => value === '' ? undefined : value, z.string().min(12).optional())
});
export function loadEnv(source = process.env) {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid environment configuration: ${result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  const { NODE_ENV, TOTP_ENCRYPTION_KEY, TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY } = result.data;
  if (NODE_ENV === 'production' && !TOTP_ENCRYPTION_KEY) throw new Error('Invalid environment configuration: TOTP_ENCRYPTION_KEY is required in production');
  if (NODE_ENV === 'production' && (!TURNSTILE_SITE_KEY || !TURNSTILE_SECRET_KEY)) throw new Error('Invalid environment configuration: both Turnstile keys are required in production');
  if (Boolean(TURNSTILE_SITE_KEY) !== Boolean(TURNSTILE_SECRET_KEY)) throw new Error('Invalid environment configuration: both Turnstile keys must be set together');
  return { ...result.data, TRUST_PROXY_HOPS: result.data.TRUST_PROXY_HOPS ?? (result.data.NODE_ENV === 'production' ? 1 : 0) };
}
