import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { authenticator } from 'otplib';

const algorithm = 'aes-256-gcm';

function encryptionKey(encodedKey) {
  const key = Buffer.from(encodedKey || '', 'base64');
  if (key.length !== 32) throw new Error('TOTP encryption key must encode 32 bytes');
  return key;
}

export function encryptTotpSecret(secret, encodedKey) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(algorithm, encryptionKey(encodedKey), iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(value => value.toString('base64')).join('.');
}

export function decryptTotpSecret(value, encodedKey) {
  const [encodedIv, encodedTag, encodedSecret] = String(value || '').split('.');
  if (!encodedIv || !encodedTag || !encodedSecret) throw new Error('Invalid encrypted TOTP secret');
  const decipher = createDecipheriv(algorithm, encryptionKey(encodedKey), Buffer.from(encodedIv, 'base64'));
  decipher.setAuthTag(Buffer.from(encodedTag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(encodedSecret, 'base64')), decipher.final()]).toString('utf8');
}

export function verifyTotp(code, secret, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = authenticator.checkDelta(code, secret, { window: 1, step: 30, epoch: now });
  return delta === null ? null : Math.floor(now / 30000) + delta;
}

export function createRecoveryCodes() {
  const codes = Array.from({ length: 8 }, () => randomBytes(16).toString('hex').toUpperCase());
  return { codes, hashes: codes.map(hashRecoveryCode) };
}

export function hashRecoveryCode(code) {
  return createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}
