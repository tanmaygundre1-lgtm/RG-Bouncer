# R.G. Bouncer Website PRD

Dec 9, 2026 · @tanmay

R.G. Bouncer & Bodyguard gets a multi-page public website, a custom admin CMS and enquiry management, built on the MERN stack. Visitors never log in. All admins have the same full access, with no role levels and no approval step.

## 1. Goals and users

1. Build trust and present the agency professionally.
2. Show each security service, previous events, training and team.
3. Turn visitors into enquiries by form, call or WhatsApp.
4. Let the business update the website without a developer.

| User | Needs |
| --- | --- |
| Event or wedding organiser | Service details, past work, a quote |
| Corporate client | Proof of capability and standards |
| Individual or VIP | Personal bodyguard information |
| Admin | Manage content and follow up enquiries |

## 2. Scope

| Release | Features |
| --- | --- |
| Version 1 | Public pages, admin login, content CMS, homepage content editor, media library, draft and publish with preview, enquiry management, email alerts, SEO and contact settings, activity logs |
| Version 2 | Scheduled publishing, version restore, multilingual site, visitor analytics |
| Out of scope | Role levels, approval workflow, staff attendance, payroll, guard scheduling, recruitment management, client portal |

## 3. Design rules

- The latest approved red homepage image is the reference for layout, section order, spacing and colours. Developers follow it.
- The text and numbers inside that image are unreadable in places. Take wording, phone numbers and data from this PRD and the admin panel.
- Section order: hero, About, team approach, services, why R.G., gallery, how we work, FAQ, quote section, footer. The image omits the gallery: add it with its category filter buttons, which the image wrongly draws under How We Work.
- One addition to the image: Events, Training and Team links in the header and footer navigation.
- Colours: wine `#2A0D11`, crimson `#D62839`, off-white `#F7F4F2`, charcoal `#1C1718`. Font: Manrope.
- Hero buttons: **Call Us** and **WhatsApp Us** only.
- Quote section: dark contact card on the left, white form on the right.
- Inner pages reuse the same header, footer, colours and components.

## 4. Public website

| Page | URL | Content |
| --- | --- | --- |
| Home | `/` | Hero, About, team approach, services, why R.G., gallery, how we work, FAQ, quote section, footer |
| About | `/about` | Introduction, mission, vision, values, approach, verified credentials, quote button |
| Services | `/services` | Cards for all published services |
| Service detail | `/services/:slug` | Hero image, introduction, what is included, use cases, deployment planning, photos, FAQs, quote button |
| Events | `/events` | Introduction, featured event, category filters, event cards, gallery |
| Event detail | `/events/:slug` | Title, category, city, date, cover, description, services provided, general requirements, gallery, related services, quote button |
| Training | `/training` | Philosophy, process, modules, conduct, physical preparation, assignment briefing |
| Team | `/team` | Introduction, personnel categories, male and female staff, supervisor roles, standards, approved photos and profiles |
| Contact | `/contact` | Address, phones, WhatsApp, email, map, hours, enquiry form |
| Get a quote | `/get-a-quote` | Quote form |
| Privacy policy | `/privacy` | What is collected, why, retention and deletion requests |

Starting services: Event Security, VIP Protection, Crowd Control, Door Security, Women's Security and Personal Bodyguard. The admin can add more. The homepage shows the first six by display order.

Starting event categories: Wedding, Corporate, Concert, VIP Protection and Private Events.

## 5. Quote form and WhatsApp

| Field | Rule |
| --- | --- |
| Name | Required |
| Contact number | Required, valid Indian mobile or international format |
| Service category | Required, from published services |
| Event location | Required |
| Services needed and number of guards | Optional text |

On submit, the site saves the enquiry, emails the admin and shows a confirmation. **Send via WhatsApp** opens WhatsApp with the details typed in and saves the enquiry in the background (rule 17.7). A hidden spam trap and a submission limit block bots. The homepage, Contact and Get a Quote forms use exactly these five fields. There is no event date field; visitors can write the date in the last box.

## 6. Admin panel

The panel lives at `/admin`. Every admin account can use every screen.

| Screen | Route | Functions |
| --- | --- | --- |
| Dashboard | `/admin/dashboard` | Total, new and follow-up enquiries; published services and events; drafts; latest enquiries and activity |
| Homepage content | `/admin/homepage` | Edit existing text, photos and button links; sections cannot be added, removed or reordered (rule 17.12) |
| Pages | `/admin/pages` | About, privacy policy, and Services and Events introductions: text, images, values, credentials, button |
| Services | `/admin/services` | Add, edit, archive, reorder; name, URL, descriptions, cover, gallery, inclusions, use cases, deployment planning, FAQs, SEO |
| Events | `/admin/events` | Add, edit, delete, search, Categories tab; details, cover, gallery order, captions, related services, featured flag, show-on-homepage photos |
| Training | `/admin/training` | Page text and modules: title, description, image, category, order, trainer details |
| Team | `/admin/team` | Categories and public profiles: name, role, introduction, photo, responsibilities, order |
| Media library | `/admin/media` | Upload, preview, rename, caption, alt text, folders, search, filter, reuse, delete unused |
| FAQs | `/admin/faqs` | Add, edit, delete, reorder |
| Enquiries | `/admin/enquiries` | See section 8 |
| Contact and settings | `/admin/settings` | Business name, logo, favicon, address, map, phones, WhatsApp, email, hours, service areas, social and legal links |
| SEO | `/admin/seo` | Fixed pages and site defaults: title, description, sharing image, canonical URL, indexing on or off |
| Admin accounts | `/admin/users` | Add or deactivate admins, reset passwords |
| Activity logs | `/admin/activity-logs` | Who did what, and when |

Activity logs record logins, failed logins, logouts, content changes, publishing, media uploads and deletions, enquiry exports and account changes.

## 7. Publishing

| Status | Visible to visitors | Meaning |
| --- | --- | --- |
| Draft | No | Being prepared |
| Published | Yes | Live |
| Archived | No | Kept for records |

- The admin saves a draft, previews it and publishes it directly.
- Editing a published item keeps the live version until **Publish** is pressed again.
- Delete always asks for confirmation.
- Version 2 adds scheduled publishing and restoring an earlier version.

## 8. Enquiry management

The list shows name, phone, service, location, date submitted and status, with search and filters.

| Status | Meaning |
| --- | --- |
| New | Not yet handled |
| Contacted | Follow-up started |
| Qualified | Requirement confirmed |
| Quoted | Quotation sent |
| Converted | Business won |
| Closed | Not going ahead |
| Spam | Junk submission |

The detail view shows the full submission, source and time. The admin can call, open WhatsApp, change status, add private notes, assign the enquiry to an admin and export to CSV.

## 9. Technology

| Layer | Choice |
| --- | --- |
| Frontend | React, Vite, React Router, Tailwind CSS, Lucide icons |
| Backend | Node.js, Express REST API |
| Database | MongoDB Atlas with Mongoose |
| Photos | Cloudinary |
| Login | Secure session cookie |
| Email alerts | A transactional email service |

```
rg-bouncer-platform/
  client/src/
    public/   pages, components, layouts
    admin/    pages, components, features
    routes/ hooks/ services/ utils/
  server/src/
    config/ models/ controllers/ routes/
    middleware/ services/ validators/ utils/
    app.js
  docs/       PRD.md, API.md, DATABASE.md
```

## 10. Database

| Collection | Main fields |
| --- | --- |
| `adminUsers` | name, email, passwordHash, active, lastLogin |
| `homeContent` | one fixed field set per homepage section |
| `pages` | fixed slug, sections, seo, status (rule 17.13) |
| `services` | title, slug, shortDescription, description, coverImage, gallery, inclusions, useCases, planning, faqs, order, seo, status |
| `events` | title, slug, categoryId, city, date, description, services, requirements, coverImage, gallery, featured, seo, status |
| `eventCategories` | name, slug, order |
| `trainingModules` | title, description, image, category, order, status |
| `staffProfiles` | displayName, role, introduction, photo, responsibilities, order, status |
| `mediaAssets` | url, publicId, name, folder, caption, altText, size, type |
| `faqs` | question, answer, order, status |
| `leads` | leadNumber, name, phone, serviceId, serviceName, location, details, status, notes, assignedTo, source, channel |
| `siteSettings` | business details, phones, whatsapp, email, hours, areas, links |
| `auditLogs` | admin, action, targetType, targetId, time |

Every collection stores created and updated times. Slugs are unique. Content fields sit inside draft and published objects (rule 17.1).

## 11. API

Base path: `/api/v1`.

| Endpoint | Methods | Access |
| --- | --- | --- |
| `/public/homepage`, `/public/pages/:slug`, `/public/settings` | GET | Public |
| `/public/services`, `/public/services/:slug` | GET | Public, published only |
| `/public/events`, `/public/events/:slug` | GET | Public, published only |
| `/public/training`, `/public/team`, `/public/faqs` | GET | Public, published only |
| `/public/leads` | POST | Public, rate limited |
| `/admin/auth/login`, `/admin/auth/logout`, `/admin/auth/me` | POST, POST, GET | Login public, others admin |
| `/admin/services`, `/events`, `/training`, `/team`, `/faqs` (each with `/:id`) | GET, POST, PUT, DELETE | Admin |
| `/admin/homepage`, `/admin/pages/:slug`, `/admin/settings` | GET, PUT | Admin |
| `/admin/media` | GET, POST, PATCH, DELETE | Admin |
| `/admin/leads`, `/admin/leads/export` | GET, PATCH | Admin |
| `/admin/users` | GET, POST, PATCH | Admin |
| `/admin/dashboard`, `/admin/audit-logs` | GET | Admin |

Paths in the content row all start with `/admin`. Lists support paging and filters.

## 12. Security and privacy

- No public admin sign-up.
- Hashed passwords, HTTP-only secure cookies, CSRF protection, session expiry and login rate limits.
- The server checks the login on every admin request and validates all input.
- Uploads: allowed image types only, real file type checked, size limit, safe filenames.
- Secret keys stay on the server. HTTPS only.
- Enquiries and private notes never appear in public APIs or activity logs.
- A privacy notice sits under the quote form. Set how long enquiries are kept.
- Have India's DPDP Act obligations reviewed before launch.
- Publish no staff identity documents, personal addresses, private numbers or deployment schedules.
- Publish no guard counts, entry weak points, security timings or confidential client names.

## 13. Quality and SEO

- Test at 1440, 1280, 768 and 390 px widths.
- Optimise and lazy-load photos.
- Use semantic HTML, keyboard access and readable contrast.
- Handle errors clearly, back up the database and monitor server errors.
- Add sitemap, robots.txt, breadcrumbs, structured data and Google Search Console.
- Express inserts each page's title and sharing tags into the HTML (rule 17.10).

## 14. Build phases

| Phase | Work |
| --- | --- |
| 1. Foundation | React and Express setup, MongoDB, models, admin login |
| 2. Core CMS | Dashboard, media library, services, publishing and preview |
| 3. Public site | Approved homepage, About, Services, Training, Team, and their admin editors |
| 4. Business | Events, enquiry form and management, WhatsApp, email alerts |
| 5. Finishing | FAQs, SEO, settings, admin accounts, activity logs, privacy page |
| 6. Launch | Testing, security checks, backups, real content, deployment |

First milestone: an admin logs in, creates a service, uploads a photo, previews it, publishes it and sees it on the website.

## 15. Done when

- [ ] The homepage matches the approved design on desktop and mobile
- [ ] All pages and links work with no horizontal scrolling on mobile
- [ ] The admin can manage every content type and media without code
- [ ] Drafts and archived items stay hidden from visitors
- [ ] A changed phone or WhatsApp number appears everywhere
- [ ] Every valid enquiry is saved, emailed and manageable
- [ ] Admin APIs reject anyone who is not logged in
- [ ] No broken images or critical console errors
- [ ] HTTPS and database backups are working

## 16. Confirm with the client before launch

- Phone numbers +91 88061 06752 and +91 96071 60484, and which one receives WhatsApp
- Business email, address for the map, hours and service areas
- Final service list
- Claims such as 24/7 support, background-checked guards and any response-time promise
- Private security (PSARA) licence details
- Actual training topics and standards
- Real event and team photos, with permission to publish
- Real client reviews only, with permission; no AI images shown as past work

## 17. Business rules and edge cases

### 17.1 Drafts and live content

- Applies to homepage content, pages, services, events, training modules, staff profiles and FAQs.
- Each record holds `status`, a `draft` object and a `published` object. Slug and display order sit outside both.
- `status` controls visibility only. Editing and saving a published item leaves it Published.
- `hasUnpublishedChanges` is true while a published item has a saved draft. Admin lists show an **Unpublished changes** label.
- Saving writes only `draft`. **Publish** copies `draft` to `published`, clears `draft` and resets the flag.
- **Discard changes** clears `draft` and resets the flag.
- Public APIs return only `published`, and only when status is Published. Preview reads `draft` through an admin-only API.
- A slug is locked after first publish, so shared links keep working.

### 17.2 Admin accounts

- An admin cannot deactivate their own account.
- The server never allows the last active admin to be deactivated.
- Deactivation ends that admin's sessions at once. The developer keeps a script to restore access.

### 17.3 Services referenced by enquiries

- Each enquiry saves `serviceId` and `serviceName` as it was at submission.
- A service that was ever published can be archived, not deleted. Only never-published drafts can be deleted.

### 17.4 Activity logs

- A log holds admin ID, action, record type, record ID, changed field names and time.
- Enquiry example: `Lead RG-0102: status New to Contacted`.
- Logs never hold customer name, phone, location, requirement text or note text.
- An export log holds the record count and time, not the search text.

### 17.5 Media use and deletion

- Content stores media IDs, never raw image URLs. Paragraphs are plain text with no embedded images.
- A photo is in use if any draft, published or archived record, site setting or SEO image refers to it.
- Check use with a live database query at delete time. Do not keep a stored `usedIn` list.
- The server blocks deleting a used photo and lists where it is used.
- A photo replaced or discarded in a draft becomes unused, unless something else refers to it.
- For an unused photo, delete from Cloudinary first, then MongoDB. If Cloudinary fails, keep the record and show an error. A file already missing counts as deleted.

### 17.6 Event categories and SEO editing

- The Categories tab in Events adds, renames and reorders categories. A category with events cannot be deleted.
- Service and event SEO is edited only inside that item's editor. `/admin/seo` covers only fixed pages and defaults.

### 17.7 Quote form, spam and WhatsApp

- WhatsApp opens whenever the form is valid. A failed save never blocks it.
- Open WhatsApp directly on the click, then save in the background, to avoid pop-up blocking.
- Spam trap filled: save nothing and show the normal confirmation.
- Limits per IP in 15 minutes, counted separately: 5 for `form`, 15 for `whatsapp`.
- Over the form limit: save nothing and ask the visitor to call or use WhatsApp.
- Over the WhatsApp limit: save nothing and show no message. The visitor's message can still be sent on WhatsApp.
- `source` is `home_form`, `quote_page` or `contact_page`. `channel` is `form` or `whatsapp`.
- The hero WhatsApp button opens a chat and creates no enquiry.

### 17.8 Homepage services

- Sort by display order, then creation time, oldest first. The admin reorders by dragging.
- Show up to six: three columns on desktop, two on tablet, one on mobile.
- With fewer than six, centre the last row. With none, hide the section.

### 17.9 Missing pages

- A draft, archived or unknown URL returns status 404 and the not-found page.

### 17.10 Page titles and link previews

- Express serves the built React app. For each request it inserts the title, description, canonical and sharing tags into `index.html`.
- Values are escaped. Express also generates the sitemap from published content.
- Version 1 uses no server-side rendering or pre-rendering.

### 17.11 Homepage gallery

- The admin marks event photos **Show on homepage**; each event photo stores `showOnHome`.
- Show up to eight marked photos from published events, newest event first.
- Filter buttons: All, then each event category that has a marked photo.
- Clicking a photo opens its event page. A **View all events** link opens `/events`.
- With no marked photos, hide the whole section.
- Use real, approved photos only.

### 17.12 Homepage editor fields

`/admin/homepage` edits these fixed fields. Cards and steps cannot be added or removed.

| Section | Editable fields |
| --- | --- |
| Hero | Small label, headline, paragraph, photo, info card title and text |
| About | Heading, paragraph, two tags |
| Team approach | Heading, paragraph, photo |
| Why R.G. | Four cards: title and description; icons are fixed |
| How we work | Four steps: title and description |
| Quote contact card | Label, heading, text |

Services, gallery and FAQs come from their own screens. Phone numbers and address come from settings.

### 17.13 Fixed pages and event categories

- `pages` has one seeded record each for home, about, services, events, training, team, contact, get-a-quote and privacy. Admins cannot add or delete them.
- Fixed pages and `homeContent` are always Published. They have no status switch, unpublish or archive, and the server rejects status changes.
- They are seeded with starting content in `published`. Edits go to `draft` until **Publish**.
- In `pages`, `seo` is a top-level field outside `draft` and `published`. An SEO save goes live at once.
- Each save updates only its own fields: `/admin/seo` changes `seo`, and content screens change `draft`. Publish and Discard never touch `seo`.
- Every record holds SEO fields. The home record holds only SEO, as its content is in `homeContent`.
- Text is edited in `/admin/pages` (about, privacy, services and events introductions), `/admin/training` and `/admin/team`.
- Contact and Get a Quote take business details from `siteSettings`.
- `events` stores `categoryId`, a reference to `eventCategories`, so a renamed category updates everywhere.
- `/public/events` returns events plus the categories that have published events.
- `/public/homepage` returns the marked gallery photos and their categories.
