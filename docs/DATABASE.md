# Database

Phase 1 stores data in MongoDB through Mongoose. Every collection uses Mongoose timestamps (`createdAt`, `updatedAt`). Content with publishable versions stores `status`, a complete `draft` object or `null`, `published`, and `firstPublishedAt`. Slugs and display order are top-level. The homepage and fixed pages start Published and retain initial content in `published`, as required by PRD 17.13. Saving changes to those records is reserved for the content API phase.

## Collections

| Collection | Purpose and key fields |
| --- | --- |
| `adminusers` | Name, unique normalized email, bcrypt password hash, active state, last login, and hidden tracked session IDs for immediate revocation. Password hashes and session IDs are excluded from ordinary reads. |
| `homecontents` | Singleton keyed by `home`; homepage publishing fields and SEO. |
| `pages` | Nine fixed unique slugs, publishing fields, and top-level SEO. |
| `services` | Unique slug, order, publishing data; seed contains seven services. Service content has `cardStyle` (`icon` or `photo`), nullable `iconMediaId`, and the existing `coverImage` media reference. |
| `landingpages` | Unique slug, order and service-style publishing data. Versioned content includes title, intro, sections, areas covered, service/FAQ IDs, CTA and SEO. Section image references are MediaAsset IDs. |
| `events` | Unique slug, order and publishing data. Category and service references are inside draft/published event content. |
| `eventcategories` | Unique slug, name, order. |
| `trainingmodules` | Unique slug, order, publishing data. |
| `staffprofiles` | Unique slug, order, publishing data. |
| `mediaassets` | Cloud URL/public ID, name, folder, caption, alt text, MIME type, byte size, Cloudinary resource type, and any raw glTF sidecar public IDs. Supports approved images, MP4 video, GLB and glTF. |
| `faqs` | Unique slug, order and publishing data; four initial draft questions have empty answers. |
| `leads` | Unique lead number, captured service snapshot, status, source/channel enums, assignment and private notes. |
| `sitesettings` | Singleton business/contact details, media references, hours, areas, links and default SEO. |
| `auditlogs` | Admin, action, target, changed field names, safe metadata and time. Auth entries include the request IP, never credentials. |
| `counters` | Atomic sequence document used to allocate `RG-0101`, `RG-0102`, etc.; also holds a short-lived lock to serialize concurrent admin deactivation checks. |

Unique indexes protect admin email, slugs, media public IDs, settings/home singleton keys, and lead numbers. Supporting indexes cover publication/list ordering, event date/category, lead status/assignee, and audit lookups. Lead numbers use `findOneAndUpdate` with `$inc` and `upsert` against a single counter document; allocation is safe under concurrent requests. Call `nextLeadNumber()` before creating each lead.

`Event` gallery content is stored in its complete draft/published content object, with each gallery entry shaped as `{ mediaId, caption, order, showOnHome }`. Event `categoryId`, related `serviceIds`, featured state, and item SEO also live in the versioned content object. The home `Page` record holds its SEO only; homepage copy lives in `homeContent`.

Service card options are stored inside both the complete draft and published content objects. `iconMediaId` is a MediaAsset reference, and the existing `coverImage` remains the service photo reference. A `photo` card style requires a cover image at publish time; `icon` cards can use the fixed Lucide fallback. `npm run migrate:service-cards` idempotently backfills existing service content with the icon default and inserts the seventh service only when its slug is absent. `npm run migrate:home-photo-style` adds the `framed` default to existing homepage hero content without overwriting edited styles.

Homepage content keeps `serviceCardBackgrounds` (a map of homepage-visible service IDs to MediaAsset IDs), hero 3D models (`modelMediaId`), expanded-state background imagery (`backgroundMediaId`), the fallback image (`photo`), model transform controls (`modelSettings`), and the About-to-services media section inside versioned `draft` / `published` objects. Homepage editors fill missing defaults when loading older records; those fields are persisted only when an admin saves and publishes a draft. `npm run migrate:home-service-card-backgrounds` idempotently initializes the map in existing homepage draft and published content without replacing existing assignments. A glTF asset's external local buffers and textures are rewritten to Cloudinary raw URLs and their provider IDs are stored on the parent MediaAsset for deletion.

## Seed behavior

`npm run seed` inserts the first-admin account from environment variables and the fixed starter content using `$setOnInsert`. It will not replace an existing record or overwrite changes. It inserts nine fixed pages, homepage content, seven Published services, three Draft keyword services, three Draft landing pages, five event categories, four Draft FAQs and site settings. The landing drafts contain distinct local copy and explicit `[required: ...]` owner-confirmation markers; they are not public until reviewed and published. It intentionally adds no events, staff profiles or training modules. The initial WhatsApp number is the first supplied phone number and requires client confirmation.

`npm run migrate:keyword-content` idempotently adds the three Draft services and landing pages when absent and adds the optional About editor fields to existing fixed-page versions. It updates quote-page copy only when the stored value still matches the original starter copy. It never replaces existing landing drafts, admin-entered About fields, or edited quote copy. The prelaunch check scans LandingPage drafts and published content for required markers, and publish validation rejects a landing page while a marker remains.

Landing-page `serviceIds` and `faqIds` are stored in the versioned content object. Public responses resolve only references that are currently Published; the public list and footer omit Draft and Archived landing pages. A landing page with `firstPublishedAt` cannot be deleted and its slug remains locked; it can be archived.
