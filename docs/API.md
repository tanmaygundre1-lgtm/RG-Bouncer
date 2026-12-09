# API (Phase 1)

Base path: `/api/v1`. JSON errors have an `error` message. Sessions use the MongoDB `sessions` collection. The cookie is named `rg.sid`, HTTP-only, SameSite=Lax, expires according to `SESSION_MAX_AGE_MS`, and is Secure in production. When deployed behind a proxy, Express trusts one proxy hop in production.

## Authentication

| Method and path | Access | Behavior |
| --- | --- | --- |
| `POST /admin/auth/login` | Public, Origin required | Body `{ "email": "...", "password": "..." }`. Requires the configured public-site Origin. Success returns `{ admin: { id, name, email }, csrfToken }` and sets the session cookie. Invalid credentials return 401. After five failed attempts per IP in 15 minutes, further attempts return 429. |
| `GET /admin/auth/me` | Session | Returns the current admin summary and CSRF token; unauthenticated/inactive sessions return 401. |
| `POST /admin/auth/logout` | Session + CSRF | Requires `x-csrf-token` to match the token returned by login or me. Destroys the session, clears the cookie and returns 204. |
| `GET /health` | Public | Returns `{ "status": "ok" }`. |

The server records login, failed-login and logout entries in `auditlogs`. Failed-login records contain no submitted email or password. CSRF uses a per-session random token and constant-time comparison. All later state-changing admin endpoints must use the same session and CSRF middleware when implemented.

No public content, lead, CMS, or general admin CRUD endpoints are implemented in Phase 1. Those are deferred to the phases specified in `PROMPTS.md`.

## Local commands

Copy `.env.example` to `.env`, configure MongoDB and a strong `SESSION_SECRET` (at least 32 characters), then run `npm install`, `npm run seed`, and `npm run dev`. For the public admin origin in development, use `http://localhost:5173`. Run `npm run admin:reset -- email@example.com "Admin Name" "new-long-password"` to create/reactivate an account or reset its password. The command defaults to the first-admin environment values when arguments are omitted.
