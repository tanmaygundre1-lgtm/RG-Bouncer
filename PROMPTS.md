# Codex prompts

Run one prompt at a time, in order. Start each only after the previous one passes its tests and you have committed it.

Before Prompt 1, put these in the project folder:

- `AGENTS.md` (project root)
- `docs/PRD.md` (export your PRD document as Markdown)
- `docs/homepage-approved.png`

---

## Prompt 1: Foundation, models, login

```text
GOAL
Phase 1: project scaffolding, all MongoDB models, seed script and admin authentication.

CONTEXT
Read AGENTS.md and docs/PRD.md fully, especially sections 9, 10, 12 and 17.

BUILD
1. npm workspaces client/ and server/, root scripts for dev, build, test, lint, seed. .env.example with MongoDB, session secret, Cloudinary, SMTP, public site URL and first-admin variables. Validate env at startup.
2. Mongoose models for all 13 collections in PRD section 10, with timestamps, enums, unique slugs and useful indexes. Add a small counters collection so leadNumber (RG-0101, RG-0102...) is generated atomically.
   - Lead: source = home_form | quote_page | contact_page, channel = form | whatsapp, notes [{text, adminId, createdAt}].
   - Event gallery items: {mediaId, caption, order, showOnHome}.
   - siteSettings: business name, logo and favicon media IDs, address, map embed URL, phone1, phone2, whatsappNumber, email, enquiryAlertEmail, hours, service areas, social and legal links, default SEO.
3. Auth: POST /api/v1/admin/auth/login and /logout, GET /me. bcrypt hashes, session stored in MongoDB, HTTP-only SameSite=Lax cookie (Secure in production), session expiry, CSRF token returned by login and me, Origin check on login, 5 failed logins per IP per 15 minutes. Set trust proxy correctly. Log login, failed login and logout.
4. Idempotent seed that never overwrites edited data:
   - First admin from env.
   - Nine fixed pages. Privacy text is "[PRIVACY POLICY TEXT REQUIRED]".
   - homeContent (PRD 17.12): label "PROFESSIONAL SECURITY SERVICES | PUNE"; headline "Stand easy. We've got the door."; paragraph "Discreet close protection and reliable event security across Pune and Maharashtra."; info card "Trained Personnel"; About heading "Security is more than just presence."; team heading "Prepared. Present. Professional."; why cards "Professional Conduct", "Assignment-Specific Planning", "Team Coordination", "Male and Female Personnel"; steps "Enquiry", "Consultation", "Security Planning", "Deployment"; quote card label "ENQUIRIES", heading "Need immediate or scheduled security?". Write short neutral supporting text with no factual claims.
   - Six services from PRD section 4, Published, with short neutral descriptions.
   - Five event categories. No events, no staff, no training modules.
   - Four FAQs as Draft with empty answers: booking notice, female personnel, background checks, areas served.
   - siteSettings: "Warje, Pune, Maharashtra", +91 88061 06752, +91 96071 60484, whatsappNumber = first number (client to confirm).
5. Script to create or reactivate an admin and reset a password from the command line (PRD 17.2).
6. docs/DATABASE.md and docs/API.md describing what you actually built.

DONE WHEN
Tests prove: login, logout and me work; wrong password and rate limit are handled; CSRF is enforced; running the seed twice creates no duplicates; concurrent leads get unique numbers.
```

---

## Prompt 2: Backend APIs

```text
GOAL
Phase 2: all content, media, settings, user and log APIs. No UI in this phase.

CONTEXT
AGENTS.md; PRD sections 6, 7, 11 and 17; code from Phase 1.

BUILD
1. One reusable publishing service for services, events, training modules, staff profiles, FAQs, pages and homeContent: save draft, publish, discard, archive, preview. Add reorder endpoints. Republishing an archived item with no draft restores it to Published.
2. Rules:
   - Slug editable only before firstPublishedAt.
   - Services ever published can be archived, never deleted (17.3).
   - Categories used by any event, draft or published, cannot be deleted (17.6).
   - pages and homeContent reject status changes, creation and deletion; pages.seo is saved separately from content (17.13).
3. Media: upload with JPEG, PNG or WebP only, verified by file signature, 5 MB limit, safe names. Delete follows 17.5: live query across every draft, published and archived record, settings and SEO images; 409 with a list of where it is used; Cloudinary first, then MongoDB.
4. Public GET APIs from PRD section 11, plus 17.8, 17.11 and 17.13:
   - /public/homepage: published home content, up to six services sorted by order then createdAt, up to eight showOnHome photos from published events (newest event date first) with their categories, published FAQs.
   - /public/events: published events and only the categories that have them.
   - Resolve media IDs to URL and alt text. Never leak draft fields.
5. Admin APIs for settings, SEO, users, dashboard and audit logs. Enforce 17.2 on the server and destroy a deactivated admin's sessions. Audit log entries as in 17.4.
6. Update docs/API.md.

DONE WHEN
Tests cover every rule in 17.1, 17.2, 17.3, 17.5, 17.6, 17.8, 17.11 and 17.13, and show that every /admin route returns 401 without a session.
```

---

## Prompt 3: Admin panel

```text
GOAL
Phase 3: the React admin panel at /admin, using the Phase 2 APIs.

CONTEXT
AGENTS.md; PRD sections 6, 7 and 17.

BUILD
- Login page, protected layout, sidebar. Lazy-load the admin bundle so public visitors do not download it.
- Every screen in the PRD section 6 table except Enquiries (Phase 5).
- Shared editor pattern: Save draft, Preview, Discard changes, Publish, "Unpublished changes" label, confirmation before delete or archive, warning before leaving unsaved edits.
- Shared media picker. Drag-and-drop ordering with a keyboard alternative.
- Events screen: Categories tab, gallery order, captions and "Show on homepage" toggles.
- Homepage editor: only the fixed fields in 17.12.
- Clear loading, empty, validation and error states. Usable on a phone.
- Preview opens the public URL with ?preview=true. The public rendering of that URL is built in Phase 4.

DONE WHEN
Lint, tests and build pass, and you list manual steps proving: log in, create a service, upload a photo, save, publish, edit again, see "Unpublished changes", discard.
```

---

## Prompt 4: Public website

```text
GOAL
Phase 4: all public pages and the approved homepage.

CONTEXT
AGENTS.md; docs/homepage-approved.png; PRD sections 3, 4, 13 and 17. Open the image before writing any markup.

BUILD
1. Shared header and footer: wine background; Home, About, Services, Events, Training, Team, Contact; white "Book Security" button to /get-a-quote; accessible mobile menu. Footer: brand, navigation, first four published services, contact details from settings, privacy link.
2. Homepage in this order, all content from the API:
   1 Hero: photo, wine overlay on the left, two buttons only, "Call Us" (tel: phone1) and "WhatsApp Us" (wa.me with digits and country code, creates no lead), info card bottom right.
   2 About: centred, two tags, link to /about.
   3 Team approach: heading, wide photo.
   4 Services: grid per 17.8, linking to detail pages.
   5 Why R.G.: 2x2 cards.
   6 Gallery: per 17.11, hidden when empty.
   7 How we work: four numbered steps.
   8 FAQ: accordion, hidden when none are published.
   9 Quote section: wine contact card left (card text, address, both phones), white form card right with the five fields in PRD section 5, privacy notice, "Request a Free Quote" and "Send via WhatsApp". Build the form UI as one reusable component; submission comes in Phase 5.
3. Pages /about, /services, /services/:slug, /events, /events/:slug, /training, /team, /contact, /get-a-quote, /privacy and a not-found page. Hide empty sections.
4. Draft preview for logged-in admins with ?preview=true using the admin preview APIs, with a "Draft preview" banner. Anonymous visitors get published content only.
5. Responsive images through Cloudinary transformations, lazy loading below the hero, semantic HTML, keyboard access.

DONE WHEN
You take Playwright screenshots of the homepage at 1440, 1280, 768 and 390 px, compare them with the approved image, fix differences, and confirm no horizontal scrolling. Changing a phone number in settings changes it everywhere.
```

---

## Prompt 5: Enquiries

```text
GOAL
Phase 5: quote submission, WhatsApp flow, email alerts and enquiry management.

CONTEXT
AGENTS.md; PRD sections 5, 8, 12 and 17.3, 17.4, 17.7.

BUILD
1. POST /api/v1/public/leads. No CSRF token needed; validate Origin and all input; limit body size. Accept Indian mobile or international numbers. Check the service is published and store serviceId plus serviceName.
2. Spam trap: return the normal success response, save and email nothing.
3. Separate per-IP limits in 15 minutes: form 5, whatsapp 15.
4. Form button: save, confirm, show errors. On 429, ask the visitor to call or use WhatsApp, with numbers from settings.
5. WhatsApp button: validate, open wa.me with an encoded message synchronously in the click handler, then POST with keepalive. Failures stay silent and never block WhatsApp.
6. Set source by page: home_form, contact_page, quote_page.
7. Email alert to enquiryAlertEmail for each saved lead, both channels. An email failure must never fail or delay saving; log it without customer details.
8. /admin/enquiries: search, filters, paging, detail view, call, WhatsApp, status, assignment, notes, CSV export of the filtered list. Protect CSV cells against formula injection. Add enquiry counts to the dashboard.

DONE WHEN
Tests cover spam trap, both limits, service snapshot after rename and archive, email failure, export escaping, and that audit logs hold no customer data.
```

---

## Prompt 6: SEO, hardening, deployment

```text
GOAL
Phase 6: search metadata, security review and deployment readiness.

CONTEXT
AGENTS.md; PRD sections 12, 13, 15, 16, 17.9 and 17.10.

BUILD
1. Express serves client/dist and injects escaped title, description, canonical, Open Graph and robots tags per route, using item SEO, then page SEO, then site defaults. Add LocalBusiness and Service JSON-LD from real stored data only. Static middleware must not bypass injection for "/".
2. Unknown, draft or archived URLs return HTTP 404 with the not-found page.
3. Dynamic /sitemap.xml (published and indexable only) and /robots.txt (disallow /admin).
4. Helmet with a Content Security Policy that allows Cloudinary, Google Fonts and the map embed. Central error handling with no stack traces in production.
5. "prelaunch" script that fails if placeholder text, missing alert email or default secrets remain.
6. docs/DEPLOY.md: environment, build, HTTPS, MongoDB Atlas backups and a restore test, error monitoring, Search Console.
7. Review the whole project against PRD sections 15 and 17. Give a table: item, pass or fail, evidence. Fix the failures.

DONE WHEN
Lint, tests and production build pass, and the table has no unexplained failures.
```
