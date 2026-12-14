# API (Phase 2)

Base path: `/api/v1`. JSON errors have an `error` message and may include `details`. Lists use `page` (default 1) and `limit` (default 20, maximum 100). The frontend and API share one origin in production; development uses the Vite `/api` proxy.

## Access rules

- Public `GET` routes return only Published content and never include `draft` fields, enquiries or private notes.
- `POST /admin/auth/login` is the only public admin route. It requires the configured `Origin` and returns the HTTP-only session cookie and CSRF token.
- Every other `/admin` route checks the session and confirms the account is active in MongoDB. All `POST`, `PUT`, `PATCH` and `DELETE` admin calls require `x-csrf-token` from login or `/admin/auth/me`.
- The `rg.sid` cookie is SameSite=Lax, HTTP-only, expires at `SESSION_MAX_AGE_MS`, and is Secure in production. Sessions are stored in MongoDB. Account deactivation destroys the tracked sessions and the active-admin check rejects a stale session immediately.

## Public routes

| Method and path | Response |
| --- | --- |
| `GET /public/homepage` | `{ content, seo, services, gallery, galleryCategories, faqs }`. Services are Published, sorted by `order` then creation time ascending, and capped at six. Gallery entries are Published event photos with `showOnHome`, sorted by event date newest first, capped at eight; categories only include photos in that result. |
| `GET /public/pages/:slug` | Fixed page `slug`, Published `content`, and its live SEO object. Unknown or non-Published pages return 404. |
| `GET /public/settings` | Public business/contact settings and resolved logo/favicon/default SEO media. `enquiryAlertEmail` is excluded. |
| `GET /public/services` and `/public/services/:slug` | Published service content only, ordered by display order and creation time. Detail miss returns 404. |
| `GET /public/landing` | Published landing-page summaries only, ordered by display order and creation time; used for the footer and service-page location links. |
| `GET /public/landing/:slug` | One Published landing page with its published related services and FAQs. Draft and archived pages return 404. |
| `GET /public/events` | `{ events, categories }`, with Published events newest first and only categories referenced by those events. |
| `GET /public/events/:slug` | One Published event and its current category. Detail miss returns 404. |
| `GET /public/training`, `/public/team`, `/public/faqs` | Published training modules, staff profiles, or FAQs only. |

Media references in public content are resolved to `{ id, url, altText }`; unavailable referenced assets resolve to `null`. Event gallery entries retain their caption, order and `showOnHome` flag. Event `categoryId`, `serviceIds`, featured state and SEO are part of the draft/published content object.

Homepage content includes `serviceCardBackgrounds`, mapping returned homepage service IDs to resolved `{ id, url, altText, type }` background media objects. Only the first six Published services are included; archived, unpublished, and other non-homepage service entries are ignored. A card uses its override, then its service cover, then the built-in wine-to-crimson gradient.

## Authentication

| Method and path | Access | Behavior |
| --- | --- | --- |
| `POST /admin/auth/login` | Public, Origin required | Body `{ email, password }`. Invalid credentials return 401; five failed attempts per IP in 15 minutes are allowed, then 429. |
| `GET /admin/auth/me` | Session | Returns the active admin summary and CSRF token. |
| `POST /admin/auth/logout` | Session + CSRF | Destroys the session and returns 204. |
| `GET /health` | Public | Returns `{ status: "ok" }`. |

Login, failed-login and logout audit records contain action and admin/target identifiers, not credentials. A failed-login audit may include the request IP.

## Content and publishing

The admin content routes are:

| Content type | Base route |
| --- | --- |
| Services | `/admin/services` |
| Events | `/admin/events` |
| Training modules | `/admin/training` |
| Staff profiles | `/admin/team` |
| FAQs | `/admin/faqs` |
| Landing pages | `/admin/landing-pages` |
| Fixed pages | `/admin/pages` |
| Homepage | `/admin/homepage` |

For services, landing pages, events, training, team and FAQs: `GET` lists with paging/filter (`status`, `search`); `POST` creates a Draft from `{ slug, order?, draft }`; `GET /:id` reads an editor record; `PUT /:id` saves the complete `{ draft, slug?, order? }`; `POST /:id/publish`, `/discard`, or `/archive` runs the shared publishing operation; `GET /:id/preview` is admin-only; `DELETE /:id` deletes where allowed; and `PATCH /reorder` accepts `{ items: [{ id, order }] }`.

Landing-page content is versioned like a service. Its `draft`/`published` object contains `title`, a two-paragraph `intro`, up to eight `{ heading, body, imageMediaId?, imageAltText? }` sections, `areasCovered`, `serviceIds`, `faqIds`, `callToAction`, and `seo`. Section bodies are limited to 1,200 characters. Image references are MediaAsset IDs, not URLs. Publishing requires exactly two intro paragraphs, at least one area, complete section text and image alt text when an image is selected; service and FAQ IDs must refer to currently Published records. Required-owner markers such as `[required: confirm supported event types]` block publishing. Landing slugs cannot use reserved public/admin route names and are locked after first publish.

Service draft and published content include `cardStyle: 'icon' | 'photo'` and nullable `iconMediaId`; the existing `coverImage` field remains the card photo. Publishing a photo-style service requires a `coverImage`. Public service responses resolve both `iconMediaId` and `coverImage` to media URL/alt-text objects. The homepage API still caps service cards at six; `/public/services` returns every published service for the services page and quote selector. Run `npm run migrate:service-cards` once after deployment to add the seventh service and backfill legacy card defaults without overwriting content.

Homepage drafts may include `serviceCardBackgrounds`, an object mapping service IDs to MediaAsset IDs. The homepage editor lists the first six Published services in homepage order. Publishing validates assigned IDs as existing images for Published services; entries for Archived or unpublished services are ignored. Deleting a service removes its key from homepage draft and published maps. Saving preserves overrides in the draft; the public homepage sees them only after Publish. `npm run migrate:home-service-card-backgrounds` initializes this map idempotently for existing homepage content.

Homepage drafts may include hero `modelMediaId`, `backgroundMediaId`, `details`, and `modelSettings` (`scale` 0.25–3 and `rotationX`, `rotationY`, `rotationZ` from -180° to 180°). The current hero `photo` remains its fallback image. The homepage `media` object supports `type: 'image' | 'video'`, `mediaId`, `videoUrl`, `heading`, and `description`; its media references stay draft-only until Publish. Supported external video URLs are HTTPS MP4, YouTube, or Vimeo.

Saving a draft keeps the current status and live published object. The response has `hasUnpublishedChanges`, true only for Published records with a non-null draft. Publishing validates required fields, copies a present draft to `published`, clears the draft and sets `firstPublishedAt` once. Publishing an Archived record with no draft restores it to Published. Discard clears only the draft. Slugs cannot change after first publish. A service with `firstPublishedAt` can be archived but cannot be deleted.

Pages have `GET /admin/pages`, `GET /:slug`, `PUT /:slug` with a complete `{ draft }`, `POST /:slug/publish`, `/discard`, and `GET /:slug/preview`. Page creation, deletion, archive and status changes are rejected. Page content saves and publishing never change top-level SEO. The editable page copy routes for Training and Team are `/admin/training/page` and `/admin/team/page`, with corresponding `/preview`, `/publish`, and `/discard` paths. Contact and quote pages use site settings for business details. Homepage content has `GET /admin/homepage`, `PUT /admin/homepage` with `{ draft }`, and `POST /publish`, `/discard`, plus `GET /preview`; it cannot be created, deleted, archived or unpublished.

The About fixed page has editable `whyChoose` points (maximum six, each with a title and description) and an optional `psaraLicenceNumber`; the number is displayed on About and in the footer only when populated. The quote page heading and introductory copy are stored in the fixed `get-a-quote` Page content.

Events have category endpoints at `/admin/events/categories`: `GET`, `POST { name, slug?, order? }`, `PATCH /:id { name?, slug?, order? }`, `PATCH /reorder { items }`, and `DELETE /:id`. A category used in any event draft or published content (including Archived events) cannot be deleted; a 409 response lists the referring event IDs, slugs and statuses.

## Media

- `GET /admin/media?page=&limit=&folder=&search=` lists assets.
- `POST /admin/media` accepts one multipart `file` (JPEG, PNG, WebP, MP4, GLB or glTF), plus optional `name`, `caption`, `altText`, and `folder`. Images are signature checked and limited to 5 MiB; MP4 and 3D files are limited to 50 MiB. glTF 2.0 files with external resources also accept repeated `resource` files paired with `resourcePath` values; each local buffer/texture must be supplied, and external URL references are rejected. Stored/provider names are generated and safe; the original filename is never used as a storage path. Cloudinary `image`, `video`, and `raw` resources are used for their respective formats.
- `PATCH /admin/media/:id` updates metadata.
- `DELETE /admin/media/:id` checks live references across every draft, published and archived content record, settings and SEO, including homepage service-card background overrides. A used asset returns 409 with `details.usedIn`. For an unused asset Cloudinary deletion happens before MongoDB deletion. A provider failure keeps the MongoDB asset and returns an error; Cloudinary's `not found` result is treated as already deleted.

Cloudinary uses its signed REST API. Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`; no raw provider credentials are returned by the API. Deleting a glTF asset also removes the raw Cloudinary files uploaded for its sidecar resources.

## Settings, SEO, users, dashboard and logs

| Method and path | Behavior |
| --- | --- |
| `GET /admin/settings`, `PUT /admin/settings` | Read settings or save only supplied allow-listed fields. Settings are live immediately. |
| `GET /admin/seo` | Returns fixed page SEO objects and site defaults. |
| `PUT /admin/seo/pages/:slug` | Saves SEO live on one of the nine fixed pages; this is separate from page drafts. |
| `PUT /admin/seo/defaults` | Saves site-level default SEO. Service/event SEO stays within that item's draft/published editor content. |
| `GET /admin/users` | Paged admin summaries, without password hashes or tracked session IDs. |
| `POST /admin/users` | Adds an active admin `{ name, email, password }`; no roles or public sign-up. |
| `PATCH /admin/users/:id` | Updates name or active state. Self-deactivation and deactivating the last active admin are rejected. Concurrent deactivations are serialized. |
| `POST /admin/users/:id/reset-password` | Sets a new password and destroys the account's sessions. |
| `GET /admin/dashboard` | Enquiry counts/latest enquiries, published service/event counts, drafts and recent activity. |
| `GET /admin/audit-logs?page=&limit=&action=&targetType=&adminId=&from=&to=` | Paged audit history; there is no search-text filter. |

Audit records store admin ID, action, target type/ID, changed field names and time. They do not record content values, enquiry details, private notes, or query/search text.

## Lead submission and enquiry management

- `POST /public/leads` accepts `{ name, phone, serviceId, location, details?, source, channel, website? }`. It requires an allowed `Origin`, a published service ID, valid field lengths and a mobile/international phone format. `website` is the honeypot: a filled value receives the ordinary success response without creating a lead or sending mail. JSON request bodies are capped at 32 KiB.
- Successful submissions snapshot the published service name and ID, allocate a sequential `RG-0101` style lead number, and return `{ message, leadNumber }`. `source` is `home_form`, `quote_page`, or `contact_page`; `channel` is `form` or `whatsapp`.
- Per-IP limits use separate 15-minute windows: five form submissions and 15 WhatsApp submissions. A form limit returns 429; the UI directs the visitor to phone or WhatsApp. The WhatsApp click opens the encoded message first and submits with `keepalive`; persistence failures are silent in the browser.
- When `siteSettings.enquiryAlertEmail` is configured, SMTP sends an alert asynchronously for either channel. Delivery failures are logged without lead details and do not affect the saved lead or response.
- All `/admin/leads` routes require an active session; mutations also require CSRF. `GET /admin/leads` supports `page`, `limit`, `search`, `status`, `channel`, `source`, `assignedTo`, `from` and `to`. Search covers lead number, customer name, phone, service snapshot and location.
- `GET /admin/leads/:id` returns the full submission and private notes. `PATCH /admin/leads/:id` accepts `status` and/or `assignedTo` (an active admin ID or null). `POST /admin/leads/:id/notes` accepts `{ text }` and records the current admin and time.
- `GET /admin/leads/export` applies the same filters and downloads CSV. Cells that could be interpreted as spreadsheet formulas are prefixed safely. The export audit entry contains only the number of exported records; enquiry audits contain field names and lead number, never customer data, note text, or search text.
- The dashboard includes total, new, follow-up and latest enquiry information.

## Page metadata, sitemap and security headers

Production Express serves `client/dist/index.html` through the document route (static middleware has `index:false`, so `/` receives metadata injection too). The document route returns 404 with the React not-found shell for unknown, draft and archived public URLs. Authenticated admin previews of existing draft service/event slugs retain the preview flow. The home hero stores `photoStyle` (`framed` or `cutout`) in the hero object; `npm run migrate:home-photo-style` adds the framed default to existing database records.

Metadata precedence is item SEO, then the fixed section page SEO for service/event details, then site defaults, then published content. Landing-page SEO is item SEO, then site defaults, then published landing-page content. HTML attributes and JSON-LD are escaped. Responses include non-empty, length-limited title and description metadata, canonical, Open Graph/Twitter tags, robots directives, WebPage/BreadcrumbList JSON-LD, stored LocalBusiness data, Service JSON-LD on published service details, and FAQPage JSON-LD where published FAQs are displayed. `/sitemap.xml` includes published, indexable fixed pages, services, events and landing pages with `lastmod`. `/robots.txt` allows `/api/v1/public/`, disallows `/admin` and `/api/v1/admin`, and links to the sitemap. Production public URLs redirect to the configured host and lowercase, trailing-slash-free paths; API and admin paths are not redirected.

Helmet sets standard security headers and a CSP limited to same-origin application assets, Cloudinary media/API, Google Fonts and Google Maps frames. Production 500 responses are generic; stack traces are written only in non-production mode.

## Local commands

Copy `.env.example` to `.env`, configure MongoDB, session secret and the first-admin values, then run `npm install`, `npm run seed`, and `npm run dev`. Run `npm run admin:reset -- email@example.com "Admin Name" "new-long-password"` to create/reactivate an account or reset a password.
