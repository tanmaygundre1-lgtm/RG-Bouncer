import mongoose from 'mongoose';
import { RateLimiterMemory, RateLimiterMongo } from 'rate-limiter-flexible';

const MINUTE = 60;
const FIFTEEN_MINUTES = 15 * MINUTE;

function limiterOptions({ keyPrefix, points, duration, limiterClass, storeClient, dbName }) {
  const options = { keyPrefix, points, duration };
  if (limiterClass === RateLimiterMongo) {
    options.storeClient = storeClient || mongoose.connection.getClient();
    options.dbName = dbName || mongoose.connection.name;
    options.tableName = 'rateLimitCounters';
  }
  return options;
}

function sendLimited(res, msBeforeNext, message = 'Too many requests') {
  res.set('Retry-After', String(Math.max(1, Math.ceil(msBeforeNext / 1000))));
  return res.status(429).json({ error: message });
}

function accountBackoff(rateLimitResult) {
  const attempt = Math.max(1, (rateLimitResult.consumedPoints || 11) - 10);
  const growingDelay = Math.min(60 * 60 * 1000, 1000 * (2 ** Math.min(attempt - 1, 12)));
  return Math.min(growingDelay, rateLimitResult.msBeforeNext);
}

function routeLimiter(limiter, getKey, message) {
  return async (req, res, next) => {
    try {
      await limiter.consume(getKey(req));
      next();
    } catch (error) {
      if (Number.isFinite(error?.msBeforeNext)) return sendLimited(res, error.msBeforeNext, message);
      next(error);
    }
  };
}

export function createRateLimiters({ limiterClass = RateLimiterMongo, storeClient, dbName } = {}) {
  const create = (keyPrefix, points, duration) => new limiterClass(
    limiterOptions({ keyPrefix, points, duration, limiterClass, storeClient, dbName }),
  );
  const publicGet = create('public-get', 120, MINUTE);
  const leadForm = create('lead-form', 5, FIFTEEN_MINUTES);
  const leadWhatsapp = create('lead-whatsapp', 15, FIFTEEN_MINUTES);
  const loginIp = create('login-ip', 5, FIFTEEN_MINUTES);
  const loginAccount = create('login-account', 10, FIFTEEN_MINUTES);
  const adminSession = create('admin-session', 300, MINUTE);

  return {
    publicGet: (req, res, next) => req.method === 'GET'
      ? routeLimiter(publicGet, request => request.ip, 'Public request limit reached')(req, res, next)
      : next(),
    lead: async (req, res, next) => {
      const limiter = req.body?.channel === 'whatsapp' ? leadWhatsapp : leadForm;
      return routeLimiter(limiter, request => request.ip, 'Submission limit reached')(req, res, next);
    },
    admin: routeLimiter(adminSession, req => req.sessionID, 'Admin request limit reached'),
    async checkLoginIp(ip) {
      try {
        const ipState = await loginIp.get(ip);
        if (ipState?.consumedPoints >= 5) return ipState.msBeforeNext;
        return null;
      } catch (error) {
        if (Number.isFinite(error?.msBeforeNext)) return error.msBeforeNext;
        throw error;
      }
    },
    async checkLoginAccount(email) {
      if (!email) return null;
      try {
        const accountState = await loginAccount.get(email);
        if (!accountState || accountState.consumedPoints < 10) return null;
        let retryState = accountState;
        try {
          await loginAccount.consume(email);
        } catch (error) {
          if (!Number.isFinite(error?.msBeforeNext)) throw error;
          retryState = error;
        }
        return accountBackoff(retryState);
      } catch (error) {
        if (Number.isFinite(error?.msBeforeNext)) return error.msBeforeNext;
        throw error;
      }
    },
    async recordLoginFailure(ip, email) {
      const failures = await Promise.all([loginIp.consume(ip), ...(email ? [loginAccount.consume(email)] : [])].map(
        promise => promise.then(() => null).catch(error => {
          if (Number.isFinite(error?.msBeforeNext)) return error;
          throw error;
        }),
      ));
      const ipDelay = failures[0]?.msBeforeNext || 0;
      const accountDelay = failures[1] ? accountBackoff(failures[1]) : 0;
      return Math.max(ipDelay, accountDelay) || null;
    },
    async clearLoginFailures(ip, email) {
      await Promise.all([loginIp.delete(ip), ...(email ? [loginAccount.delete(email)] : [])]);
    },
  };
}

export { RateLimiterMemory, sendLimited };
