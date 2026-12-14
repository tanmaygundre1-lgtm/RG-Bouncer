# Production deployment and launch checklist

## Environment

Use the root `.env.example` as a key list, then create a private production `.env` in the server's runtime environment. Do not commit the production file. Set:

- `NODE_ENV=production`, the listening `PORT`, and `PUBLIC_SITE_URL=https://…`.
- A production MongoDB Atlas `MONGODB_URI` restricted to the application network/user, and a randomly generated `SESSION_SECRET` of at least 32 characters.
- `TOTP_ENCRYPTION_KEY`, generated as a base64-encoded 32-byte key for each environment (for example, `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`). Keep it stable and backed up securely; changing it makes existing TOTP secrets unreadable.
- `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` from the Cloudflare Turnstile widget configured for the production hostname.
- A unique `FIRST_ADMIN_NAME`, real `FIRST_ADMIN_EMAIL`, and strong `FIRST_ADMIN_PASSWORD` when seeding the first admin. These values are not needed by the running application after seeding. Run `npm run admin:reset -- email@example.com "Admin Name" "new-long-password"` if access needs recovery.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` for uploads.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`/`SMTP_PASS` when required by the relay, and `SMTP_FROM` for enquiry alerts.

Seed once with `npm run seed`. Set the actual alert recipient in Admin → Contact & settings (`enquiryAlertEmail`), publish the approved privacy notice and replace any remaining placeholder copy. The seed deliberately leaves the alert recipient blank and privacy policy marked as required.

## Build and run

From the repository root:

```sh
npm ci
npm run lint
npm test
npm run build
npm run prelaunch
npm start -w server
```

The build creates `client/dist`; in production Express serves that build and injects route metadata. Run the server behind trusted TLS proxies and configure `TRUST_PROXY_HOPS` to match the exact number of proxies before Express: `1` for an ALB directly in front of the app, or `2` for CloudFront followed by an ALB. In production the default is `1`; in development and tests it is `0`. This setting controls Express client-IP detection and secure-cookie proxy behavior. Keep MongoDB, the session store and SMTP credentials private; expose only HTTPS web traffic.

Helmet adds CSP and standard browser security headers. The policy permits same-origin application code, Cloudinary image/connect endpoints, Google Fonts, and Google Maps frames. If an approved map provider changes, update the CSP deliberately and cover it with a header test.

## Admin two-factor sign-in and Turnstile

After deploying the keys, sign in and open Admin → Contact & settings → **Set up two-factor sign-in**. Scan the QR code with an authenticator app, confirm with a current six-digit code, and store the one-time recovery codes somewhere secure. The codes are shown only once. Do not copy the encryption key or recovery codes into activity logs or tickets.

For a lost device, run the recovery utility directly on the application server, using the admin account email:

```sh
npm run admin:disable-2fa -- admin@example.com
```

The admin can then sign in with their password and enroll a new authenticator. This command connects to the configured MongoDB database and is not an API endpoint; restrict shell access to trusted operators.

Turnstile verification is required for public quote-form submissions in production. The quote form loads Cloudflare's widget only when the form is mounted. The form's WhatsApp action continues to open WhatsApp and save its enquiry in the background without requiring a Turnstile token.

## Local MongoDB SRV DNS troubleshooting

If Node reports `ECONNREFUSED querySrv` for an Atlas `mongodb+srv://` URI, check the resolver Node is using with `node -p "require('node:dns').getServers()"`. On Windows, the development launcher detects a loopback-only Node resolver and uses the DNS servers configured in Windows before importing the API. This fallback applies only to `NODE_ENV=development`; production uses the resolver supplied by the AWS VPC. Repair the local DNS forwarder or Windows DNS configuration if the fallback cannot find a usable server.

## HTTPS and cookies

Terminate TLS at the platform load balancer or reverse proxy, redirect HTTP to HTTPS there, and enable HSTS only after HTTPS is verified on the production hostname. Express sets the session cookie `Secure` in production. Check the login, logout, CSRF, public quote form, image loading, Google Fonts and map embed over the final HTTPS origin.

## MongoDB Atlas backups and restore test

Enable Atlas scheduled snapshots (and point-in-time recovery where the plan supports it). Restrict backup access to designated operators and retain backups according to the approved customer-data retention policy. Record the selected backup frequency and retention window in the operations runbook.

Before launch, restore a recent snapshot to a separate, access-restricted test cluster. Verify that the restored database contains the fixed pages, settings, services, admin accounts, leads, counters and media references; run the application against the restored cluster and exercise admin login, a test enquiry, and media-reference reads. Do not run restore verification against production. Record the restore date, source snapshot, target cluster and result without copying customer enquiry details into the record.

## Error monitoring

Connect production process errors and platform health/restart events to the chosen error-monitoring service. Alert on sustained 5xx responses, process restarts, MongoDB connection failures, SMTP delivery failures and Cloudinary upload/delete failures. Verify that captured request context excludes passwords, session/CSRF tokens, enquiry fields, private notes and search/export query text. The application returns generic 500 responses in production; use restricted server-side logs for diagnostics.

## Search Console and launch verification

After DNS and HTTPS are live, verify the property in Google Search Console, submit `https://<production-host>/sitemap.xml`, and inspect the homepage plus representative service, event and fixed-page URLs. Confirm canonical URLs, titles/descriptions, Open Graph tags, LocalBusiness/Service structured data, robots directives and 404 responses.

The robots policy must allow `/api/v1/public/` so search crawlers can load published page content, and disallow `/api/v1/admin` and `/admin`. Public page requests use the canonical host and lowercase paths without a trailing slash. Run `npm run seo:apply -- --dry-run` to preview SEO defaults before applying them, and `SEO_CHECK_BASE_URL=https://<production-host> node scripts/seo-check.mjs` to compare JavaScript-enabled and JavaScript-disabled page output.

Run `npm run prelaunch` against the production database and environment. It exits non-zero for placeholder copy, missing enquiry alert email, sample secrets, missing SMTP sender/host, a non-HTTPS public URL or non-production mode. The prelaunch command does not verify external DNS, TLS, backup jobs, actual SMTP delivery, Search Console ownership, or real-world client confirmations; perform those checks above and in PRD section 16 before announcing launch.

## Client and privacy confirmations

Before release, confirm the phone and WhatsApp destination, business email, map address, hours, service areas, final service list, any factual claims/licence details, and permissions for real team/event photos and reviews. The privacy notice text and enquiry retention duration require an approved policy; this implementation does not delete leads automatically. Obtain a review of India's DPDP Act obligations before launch.
