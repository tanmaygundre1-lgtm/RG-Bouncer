# Production deployment and launch checklist

## Environment

Use the root `.env.example` as a key list, then create a private production `.env` in the server's runtime environment. Do not commit the production file. Set:

- `NODE_ENV=production`, the listening `PORT`, and `PUBLIC_SITE_URL=https://…`.
- A production MongoDB Atlas `MONGODB_URI` restricted to the application network/user, and a randomly generated `SESSION_SECRET` of at least 32 characters.
- A unique `FIRST_ADMIN_NAME`, real `FIRST_ADMIN_EMAIL`, and strong `FIRST_ADMIN_PASSWORD`. Run `npm run admin:reset -- email@example.com "Admin Name" "new-long-password"` if access needs recovery.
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

The build creates `client/dist`; in production Express serves that build and injects route metadata. Run the server behind one trusted TLS reverse proxy. `trust proxy` is set to one hop in production so secure cookies and client IP limits use the forwarded connection details. Change the hop count in `server/src/app.js` if the production topology differs. Keep MongoDB, the session store and SMTP credentials private; expose only HTTPS web traffic.

Helmet adds CSP and standard browser security headers. The policy permits same-origin application code, Cloudinary image/connect endpoints, Google Fonts, and Google Maps frames. If an approved map provider changes, update the CSP deliberately and cover it with a header test.

## HTTPS and cookies

Terminate TLS at the platform load balancer or reverse proxy, redirect HTTP to HTTPS there, and enable HSTS only after HTTPS is verified on the production hostname. Express sets the session cookie `Secure` in production. Check the login, logout, CSRF, public quote form, image loading, Google Fonts and map embed over the final HTTPS origin.

## MongoDB Atlas backups and restore test

Enable Atlas scheduled snapshots (and point-in-time recovery where the plan supports it). Restrict backup access to designated operators and retain backups according to the approved customer-data retention policy. Record the selected backup frequency and retention window in the operations runbook.

Before launch, restore a recent snapshot to a separate, access-restricted test cluster. Verify that the restored database contains the fixed pages, settings, services, admin accounts, leads, counters and media references; run the application against the restored cluster and exercise admin login, a test enquiry, and media-reference reads. Do not run restore verification against production. Record the restore date, source snapshot, target cluster and result without copying customer enquiry details into the record.

## Error monitoring

Connect production process errors and platform health/restart events to the chosen error-monitoring service. Alert on sustained 5xx responses, process restarts, MongoDB connection failures, SMTP delivery failures and Cloudinary upload/delete failures. Verify that captured request context excludes passwords, session/CSRF tokens, enquiry fields, private notes and search/export query text. The application returns generic 500 responses in production; use restricted server-side logs for diagnostics.

## Search Console and launch verification

After DNS and HTTPS are live, verify the property in Google Search Console, submit `https://<production-host>/sitemap.xml`, and inspect the homepage plus representative service, event and fixed-page URLs. Confirm canonical URLs, titles/descriptions, Open Graph tags, LocalBusiness/Service structured data, robots directives and 404 responses. Check `https://<production-host>/robots.txt` disallows `/admin` and `/api`.

Run `npm run prelaunch` against the production database and environment. It exits non-zero for placeholder copy, missing enquiry alert email, sample secrets, missing SMTP sender/host, a non-HTTPS public URL or non-production mode. The prelaunch command does not verify external DNS, TLS, backup jobs, actual SMTP delivery, Search Console ownership, or real-world client confirmations; perform those checks above and in PRD section 16 before announcing launch.

## Client and privacy confirmations

Before release, confirm the phone and WhatsApp destination, business email, map address, hours, service areas, final service list, any factual claims/licence details, and permissions for real team/event photos and reviews. The privacy notice text and enquiry retention duration require an approved policy; this implementation does not delete leads automatically. Obtain a review of India's DPDP Act obligations before launch.
