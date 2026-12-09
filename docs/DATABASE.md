# Database

Phase 1 stores data in MongoDB through Mongoose. Every collection uses Mongoose timestamps (`createdAt`, `updatedAt`). Content with publishable versions stores `status`, a complete `draft` object or `null`, `published`, and `firstPublishedAt`. Slugs and display order are top-level. The homepage and fixed pages start Published and retain initial content in `published`, as required by PRD 17.13. Saving changes to those records is reserved for the content API phase.

## Collections

| Collection | Purpose and key fields |
| --- | --- |
| `adminusers` | Name, unique normalized email, bcrypt password hash, active state, last login, and hidden tracked session IDs for immediate revocation. Password hashes and session IDs are excluded from ordinary reads. |
| `homecontents` | Singleton keyed by `home`; homepage publishing fields and SEO. |
| `pages` | Nine fixed unique slugs, publishing fields, and top-level SEO. |
| `services` | Unique slug, order, publishing data; seed contains the six PRD services. |
| `events` | Unique slug, order and publishing data. Category and service references are inside draft/published event content. |
| `eventcategories` | Unique slug, name, order. |
| `trainingmodules` | Unique slug, order, publishing data. |
| `staffprofiles` | Unique slug, order, publishing data. |
| `mediaassets` | Cloud URL/public ID, name, folder, caption, alt text, image MIME type, byte size. |
| `faqs` | Unique slug, order and publishing data; four initial draft questions have empty answers. |
| `leads` | Unique lead number, captured service snapshot, status, source/channel enums, assignment and private notes. |
| `sitesettings` | Singleton business/contact details, media references, hours, areas, links and default SEO. |
| `auditlogs` | Admin, action, target, changed field names, safe metadata and time. Auth entries include the request IP, never credentials. |
| `counters` | Atomic sequence document used to allocate `RG-0101`, `RG-0102`, etc.; also holds a short-lived lock to serialize concurrent admin deactivation checks. |

Unique indexes protect admin email, slugs, media public IDs, settings/home singleton keys, and lead numbers. Supporting indexes cover publication/list ordering, event date/category, lead status/assignee, and audit lookups. Lead numbers use `findOneAndUpdate` with `$inc` and `upsert` against a single counter document; allocation is safe under concurrent requests. Call `nextLeadNumber()` before creating each lead.

`Event` gallery content is stored in its complete draft/published content object, with each gallery entry shaped as `{ mediaId, caption, order, showOnHome }`. Event `categoryId`, related `serviceIds`, featured state, and item SEO also live in the versioned content object. The home `Page` record holds its SEO only; homepage copy lives in `homeContent`.

## Seed behavior

`npm run seed` inserts the first-admin account from environment variables and the fixed starter content using `$setOnInsert`. It will not replace an existing record or overwrite changes. It inserts nine fixed pages, homepage content, six Published services, five event categories, four Draft FAQs and site settings. It intentionally adds no events, staff profiles or training modules. The initial WhatsApp number is the first supplied phone number and requires client confirmation.
