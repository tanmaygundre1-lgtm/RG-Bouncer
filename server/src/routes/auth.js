import { Router } from 'express';
import bcrypt from 'bcrypt';
import QRCode from 'qrcode';
import { authenticator } from 'otplib';
import { z } from 'zod';
import { AdminUser } from '../models/index.js';
import { csrfToken, requireAdmin, requireCsrf } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { sendLimited } from '../middleware/rateLimit.js';
import { createRecoveryCodes, decryptTotpSecret, encryptTotpSecret, hashRecoveryCode, verifyTotp } from '../services/totp.js';

const DUMMY_PASSWORD_HASH = '$2b$12$eIqHl3yHwZ.zw5m.TJ6FE.FOJAkq7U4MuxoA52yrZQ.8arSz6lyTW';
const sessionCall = (session, method) => new Promise((resolve, reject) => session[method](error => error ? reject(error) : resolve()));

export function createAuthRouter({ publicSiteUrl = process.env.PUBLIC_SITE_URL, rateLimiters } = {}) {
  const router = Router();
  const credentialsSchema = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(128) });
  const codeSchema = z.object({ code: z.string().trim().min(1).max(64) }).strict();
  const checkOrigin = (req, res, next) => {
    try {
      if (req.get('origin') !== new URL(publicSiteUrl).origin) return res.status(403).json({ error: 'Invalid origin' });
      next();
    } catch (error) {
      next(error);
    }
  };

  async function completeLogin(req, res, admin) {
    await sessionCall(req.session, 'regenerate');
    req.session.adminId = String(admin._id);
    req.session.absoluteExpiresAt = Date.now() + 12 * 60 * 60 * 1000;
    req.session.csrfToken = csrfToken();
    await sessionCall(req.session, 'save');
    const active = await AdminUser.updateOne(
      { _id: admin._id, active: true },
      { $set: { lastLogin: new Date() }, $addToSet: { sessionIds: req.sessionID } }
    );
    if (!active.matchedCount) {
      await sessionCall(req.session, 'destroy');
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    await recordAudit({ adminId: admin._id, action: 'login', targetId: admin._id });
    res.json({
      admin: { id: admin.id, name: admin.name, email: admin.email, totpEnabled: admin.totpEnabled },
      csrfToken: req.session.csrfToken
    });
    return undefined;
  }

  async function rejectCode(req, res, email, adminId) {
    const retryAfter = await rateLimiters?.recordLoginFailure(req.ip, email);
    await recordAudit({ adminId, action: 'login_failed', targetId: adminId || '', metadata: { ip: req.ip } });
    if (retryAfter) return sendLimited(res, retryAfter, 'Too many failed login attempts');
    return res.status(401).json({ error: 'Invalid verification code' });
  }

  router.post('/login', checkOrigin, async (req, res, next) => {
    try {
      const ipRetryAfter = await rateLimiters?.checkLoginIp(req.ip);
      if (ipRetryAfter) {
        await recordAudit({ action: 'login_failed', metadata: { ip: req.ip, reason: 'rate_limited' } });
        return sendLimited(res, ipRetryAfter, 'Too many failed login attempts');
      }
      const credentials = credentialsSchema.safeParse(req.body);
      const email = credentials.success ? credentials.data.email.trim().toLowerCase() : '';
      const password = credentials.success ? credentials.data.password : '';
      const accountRetryAfter = await rateLimiters?.checkLoginAccount(email);
      if (accountRetryAfter) {
        await recordAudit({ action: 'login_failed', metadata: { ip: req.ip, reason: 'rate_limited' } });
        return sendLimited(res, accountRetryAfter, 'Too many failed login attempts');
      }
      const admin = await AdminUser.findOne({ email }).select('+passwordHash');
      const validPassword = await bcrypt.compare(password, admin?.active ? admin.passwordHash : DUMMY_PASSWORD_HASH);
      if (!admin || !admin.active || !validPassword) {
        const retryAfter = await rateLimiters?.recordLoginFailure(req.ip, email);
        await recordAudit({ adminId: admin?._id || null, action: 'login_failed', targetId: admin?._id || '', metadata: { ip: req.ip } });
        if (retryAfter) return sendLimited(res, retryAfter, 'Too many failed login attempts');
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      if (admin.totpEnabled) {
        await sessionCall(req.session, 'regenerate');
        req.session.pendingAdminId = String(admin._id);
        req.session.pendingLoginExpiresAt = Date.now() + 5 * 60 * 1000;
        await sessionCall(req.session, 'save');
        return res.json({ twoFactorRequired: true });
      }

      await rateLimiters?.clearLoginFailures(req.ip, email);
      return await completeLogin(req, res, admin);
    } catch (error) {
      next(error);
      return undefined;
    }
  });

  router.post('/login/verify', checkOrigin, async (req, res, next) => {
    try {
      const pendingId = req.session?.pendingAdminId;
      if (!pendingId || !req.session.pendingLoginExpiresAt || req.session.pendingLoginExpiresAt <= Date.now()) {
        if (pendingId) await sessionCall(req.session, 'destroy');
        return res.status(401).json({ error: 'Authentication required' });
      }
      const parsed = codeSchema.safeParse(req.body);
      const code = parsed.success ? parsed.data.code : '';
      const admin = await AdminUser.findOne({ _id: pendingId, active: true }).select('+totpSecretEncrypted +recoveryCodeHashes');
      if (!admin?.totpEnabled || !admin.totpSecretEncrypted) {
        await sessionCall(req.session, 'destroy');
        return res.status(401).json({ error: 'Authentication required' });
      }

      const ipRetryAfter = await rateLimiters?.checkLoginIp(req.ip);
      if (ipRetryAfter) return sendLimited(res, ipRetryAfter, 'Too many failed login attempts');
      const accountRetryAfter = await rateLimiters?.checkLoginAccount(admin.email);
      if (accountRetryAfter) return sendLimited(res, accountRetryAfter, 'Too many failed login attempts');

      let accepted = false;
      if (parsed.success && /^\d{6}$/.test(code)) {
        const secret = decryptTotpSecret(admin.totpSecretEncrypted, req.app.locals.env.TOTP_ENCRYPTION_KEY);
        const step = verifyTotp(code, secret);
        if (step !== null) {
          const result = await AdminUser.updateOne({ _id: admin._id, totpEnabled: true, totpLastUsedStep: { $lt: step } }, { $set: { totpLastUsedStep: step } });
          accepted = result.modifiedCount === 1;
        }
      } else if (parsed.success) {
        const hash = hashRecoveryCode(code);
        const result = await AdminUser.updateOne(
          { _id: admin._id, totpEnabled: true, recoveryCodeHashes: hash },
          { $pull: { recoveryCodeHashes: hash } }
        );
        accepted = result.modifiedCount === 1;
      }

      if (!accepted) return rejectCode(req, res, admin.email, admin._id);
      await rateLimiters?.clearLoginFailures(req.ip, admin.email);
      return await completeLogin(req, res, admin);
    } catch (error) {
      next(error);
      return undefined;
    }
  });

  router.get('/me', requireAdmin, async (req, res, next) => {
    try {
      const admin = await AdminUser.findOne({ _id: req.session.adminId, active: true });
      if (!admin) {
        req.session.destroy(() => {});
        return res.status(401).json({ error: 'Authentication required' });
      }
      req.session.csrfToken ||= csrfToken();
      res.json({
        admin: { id: admin.id, name: admin.name, email: admin.email, totpEnabled: admin.totpEnabled },
        csrfToken: req.session.csrfToken
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/totp/setup', requireAdmin, requireCsrf, async (req, res, next) => {
    try {
      if (req.admin.totpEnabled) return res.status(409).json({ error: 'Two-factor sign-in is already enabled' });
      const key = req.app.locals.env.TOTP_ENCRYPTION_KEY;
      if (!key) return res.status(503).json({ error: 'Two-factor setup is unavailable' });
      const secret = authenticator.generateSecret();
      req.session.pendingTotpSecretEncrypted = encryptTotpSecret(secret, key);
      await sessionCall(req.session, 'save');
      const uri = authenticator.keyuri(req.admin.email, 'R.G. Bouncer & Bodyguard', secret);
      res.json({ qrCodeDataUrl: await QRCode.toDataURL(uri), secret });
    } catch (error) {
      next(error);
    }
  });

  router.post('/totp/confirm', requireAdmin, requireCsrf, async (req, res, next) => {
    try {
      const parsed = codeSchema.parse(req.body);
      const encryptedSecret = req.session.pendingTotpSecretEncrypted;
      if (!encryptedSecret) return res.status(400).json({ error: 'Start two-factor setup first' });
      const key = req.app.locals.env.TOTP_ENCRYPTION_KEY;
      const secret = decryptTotpSecret(encryptedSecret, key);
      const step = verifyTotp(parsed.code, secret);
      if (step === null) return res.status(400).json({ error: 'Invalid verification code' });
      const { codes, hashes } = createRecoveryCodes();
      const result = await AdminUser.updateOne(
        { _id: req.admin._id, active: true, totpEnabled: false },
        { $set: { totpSecretEncrypted: encryptedSecret, totpEnabled: true, recoveryCodeHashes: hashes, totpLastUsedStep: step } }
      );
      if (!result.modifiedCount) return res.status(409).json({ error: 'Two-factor sign-in is already enabled' });
      delete req.session.pendingTotpSecretEncrypted;
      await sessionCall(req.session, 'save');
      await recordAudit({ adminId: req.admin._id, action: 'totp_enabled', targetId: req.admin._id });
      res.json({ recoveryCodes: codes });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', requireAdmin, requireCsrf, async (req, res, next) => {
    const adminId = req.session.adminId;
    try {
      await Promise.all([
        recordAudit({ adminId, action: 'logout', targetId: adminId }),
        AdminUser.updateOne({ _id: adminId }, { $pull: { sessionIds: req.sessionID } })
      ]);
      req.session.destroy(error => {
        if (error) return next(error);
        res.clearCookie('rg.sid');
        res.status(204).end();
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

const router = createAuthRouter();
export default router;
