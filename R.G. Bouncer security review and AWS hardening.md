# R.G. Bouncer security review and AWS hardening

Dec 11, 2026 · @tanmay

The code is a solid base, but it is not ready for AWS yet: six high-priority gaps remain, mainly no real rate limiting, a vulnerable MongoDB driver and no second factor on the admin login.

## What I checked and what is already good

I read all server code, the SEO injection, the media upload code, the client's risky spots (links, iframes, HTML rendering) and ran `npm audit` on the lockfile. I did not run the app or the tests, and this is not a penetration test.

Already done well:

- Passwords use bcrypt (cost 12); the session is regenerated on login; the cookie is `httpOnly`, `Secure` in production and `SameSite=Lax`.
- Every admin change needs a CSRF token (timing-safe compare); login and the quote form also check the `Origin` header.
- All input goes through strict Zod schemas; search text is regex-escaped; MongoDB operators cannot be injected through query strings.
- React escapes output and there is no `dangerouslySetInnerHTML`. The SEO tags are HTML-escaped and JSON-LD escapes `<`.
- CSV export blocks spreadsheet formula injection. Upload checks look at the real file signature, not only the file name.
- Helmet sets CSP, `frame-ancestors 'none'` and HSTS. JSON bodies are limited to 32 KB. Production 500 errors are generic.
- The zip contains no secrets and `.env` is git-ignored. Audit logs hold no enquiry details.

Role-based login is not needed for one owner. Keep exactly one active admin account.

## Fix before deploy (high priority)

1. **No real rate limiting (your Issue 3).** The only limits are two in-memory counters (login, enquiry form). They reset on every restart, are not shared between servers, and their lists grow without limit. The enquiry limit runs after a database lookup, so each flood request still costs a query. Every public GET (`/homepage`, `/events`, `/services`) is unlimited. `/events` returns all events with no paging. Details and numbers are in the API abuse section.
2. **Vulnerable MongoDB driver.** `npm audit` reports 3 critical advisories in `mongodb` (pulled in by `mongoose` and `connect-mongo`); the fix is driver 7.10.0 or newer. The root `package.json` pins the driver to 6.22.0 with an override, so a plain `npm update` will not fix it. Upgrade `mongoose`, `connect-mongo` and the driver together, then run the tests.
3. **No second factor on the admin login.** The admin panel will be on the public internet and one stolen password gives full control of the site and every customer enquiry. Add TOTP (authenticator app) 2FA. Also, resetting a password needs no current password, so a hijacked session can lock the owner out; require the current password.
4. **Wrong client IP behind CloudFront or ALB.** `trust proxy` is fixed at 1 hop. With CloudFront then ALB the app sees 2 hops; with 1 hop set, every visitor looks like one CloudFront address, so five failed logins can lock out everyone, including you, and the rate limits become useless. Make the hop count an environment setting and test it.
5. **`dns.setServers(['8.8.8.8','8.8.4.4'])` in `server/src/index.js`.** It forces Google DNS, bypasses the AWS VPC resolver and breaks private MongoDB connections (PrivateLink or peering). Delete the line.
6. **The quote form can be spammed.** The `Origin` check only stops browsers; a script can send any `Origin`. One bot network can fill the database and send an email per enquiry. Add Cloudflare Turnstile (free) or reCAPTCHA, a WAF rate rule, and move the rate check before the database query.

## Fix soon (medium priority)

- **Map link accepts any URL scheme.** `mapEmbedUrl` uses Zod `url()`, which I tested: it accepts `javascript:` and `data:` URLs. CSP blocks most abuse, but restrict it to `https://www.google.com/maps/embed`.
- **Login reveals which emails exist.** For an unknown email the server skips bcrypt, so the reply is faster. Always compare against a dummy hash.
- **bcryptjs is pure JavaScript.** Each login attempt blocks the server for hundreds of milliseconds, so a distributed login flood can freeze the site. Use native `bcrypt` or `argon2`, and keep the WAF login rule.
- **No timeouts.** Set `headersTimeout` 15 s, `requestTimeout` 30 s (120 s for the upload route only), `keepAliveTimeout` 65 s (above the ALB's 60 s idle timeout, otherwise random 502 errors), Mongo `serverSelectionTimeoutMS` 5 s and `maxTimeMS` 5 s on public reads.
- **Uploads are fully held in memory.** A 50 MB video becomes several copies in RAM. Allow one or two uploads at once and set a container memory limit. If you do not use 3D models or MP4 video, switch those upload types off.
- **Public API is uncached and unbounded.** `/events` and the homepage load every published event. Add paging or a limit, plus `Cache-Control: public, max-age=60` so CloudFront absorbs crawlers.
- **Error messages.** The handler returns raw Mongoose and duplicate-key messages with status 400 or 409. In production send fixed messages.
- **Secrets and env.** `FIRST_ADMIN_PASSWORD` must exist in the runtime environment forever. Keep secrets in AWS Secrets Manager or Parameter Store, and make the first-admin variables optional after the seed.
- **Sessions.** The cookie slides for 8 hours with no absolute limit. Use 2 hours idle and 12 hours maximum.
- **Operations.** No graceful shutdown, no `unhandledRejection` handler, and `/health` does not check the database. Add `/health/ready` for the load balancer.
- **Packaging.** There is no Dockerfile. Add a multi-stage, non-root image that installs only production dependencies.

## API abuse protection (your Issue 3)

Use two layers: AWS WAF stops floods before they reach the server, and the app enforces limits itself in case WAF is bypassed or misconfigured. The numbers below are starting values; run each WAF rule in Count mode for a week, check the logs, then switch to Block.

| Layer | What | Limit | When exceeded |
| --- | --- | --- | --- |
| App | Public GET routes, per IP | 120 per minute | 429 with `Retry-After` |
| App | Quote form, per IP | 5 form and 15 WhatsApp per 15 min (keep), checked before any database call | 429 |
| App | Admin login, per IP | 5 failures per 15 min (keep) | 429 |
| App | Admin login, per account | 10 failures per 15 min, then a growing delay (not a hard lock, so you cannot be locked out by an attacker) | 429 |
| App | Admin API, per session | 300 per minute | 429 |
| App | Requests in flight | 200 at once, uploads 2 at once | 503 |
| App | JSON body | 32 KB (keep); uploads 5 MB image, 50 MB video (keep) | 413 |
| App | Timeouts | headers 15 s, request 30 s, uploads 120 s | connection closed |
| WAF | All requests, per IP | 1,000 per 5 min | Block |
| WAF | Paths starting `/api/`, per IP | 300 per 5 min | Block |
| WAF | `POST /api/v1/public/leads`, per IP | 10 per 5 min | Block |
| WAF | `POST /api/v1/admin/auth/login`, per IP | 20 per 5 min | Block |
| WAF | AWS managed rule groups | Common, Known Bad Inputs, IP Reputation | Block |
| WAF | `/admin` and `/api/v1/admin` | Allow only India, or only your own IPs if you have a fixed IP | Block |

Two things to know:

- Store the app's counters in MongoDB (a library such as `rate-limiter-flexible` does this) so they survive restarts and work with more than one server.
- WAF can only inspect the first part of a request body, so keep the app's own size limits; do not rely on WAF for body size.

## AWS setup checklist

Recommended request path, one container running the Node app (it serves the built site and the API from one origin):

1. Visitor, over HTTPS to your domain in Route 53.
2. CloudFront with an ACM certificate (created in us-east-1) and AWS WAF attached.
3. Application Load Balancer, HTTPS only, in public subnets.
4. The Node container on ECS Fargate (or one EC2 instance) in private subnets, one task at first.
5. MongoDB Atlas, Cloudinary and your SMTP service over outbound HTTPS or TLS.

**Network**

- Allow ALB traffic only from the CloudFront origin-facing managed prefix list, and have the ALB or WAF require a secret header that CloudFront adds. Otherwise attackers can call the ALB directly and skip WAF.
- The container's security group accepts traffic only from the ALB's group. No SSH; use SSM Session Manager.
- In Atlas, allow only your NAT gateway's fixed IP (or use PrivateLink). Never `0.0.0.0/0`.

**CloudFront**

- Forward the `Origin` header, all cookies and the `x-csrf-token` header for `/api/v1/admin/*`, and never cache that path. The app rejects logins and enquiries without the right `Origin`.
- Cache `/assets/*` for a long time and `/api/v1/public/*` for 60 seconds. Redirect `www` to the one exact domain you put in `PUBLIC_SITE_URL`; the origin check compares it exactly.
- Set `trust proxy` to 2 for CloudFront then ALB, or 1 for ALB only. Test by logging `req.ip` from a test request.

**Secrets and accounts**

- Put `MONGODB_URI`, `SESSION_SECRET`, Cloudinary and SMTP keys in Secrets Manager or Parameter Store. Generate a new `SESSION_SECRET` of 64 random characters for production.
- Turn on MFA for the AWS root user, your IAM users, Atlas and Cloudinary. Create a separate Atlas database user for the app with read and write on one database only.
- Run the seed once, then change the first admin's password from the panel and remove the seed variables.

**Monitoring and backups**

- CloudWatch alarms: 5xx responses, WAF blocked-request spikes, container restarts, CPU and memory. An AWS Budget alarm for cost.
- Turn on CloudTrail and GuardDuty. Send app logs to CloudWatch with a 30-day retention.
- Atlas snapshots with a tested restore (see `docs/DEPLOY.md`). Alert on a rise of `login_failed` entries in the audit log.

**Before you announce the site**

- Run `npm audit`, the tests and `npm run prelaunch` against production settings.
- Test login, logout, an enquiry and a media upload over the final HTTPS domain, and confirm the cookie is `Secure`.
- Check security headers with an online scanner and confirm `/admin` and `/api/v1/admin` are blocked for other countries.
