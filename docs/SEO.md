# SEO keyword map and implementation notes

## Keyword map

| Page | Main keyword | Extra keywords | Title (max 60 characters) |
| --- | --- | --- | --- |
| `/` | security agency in Pune | bouncer services in Pune, Security Agency in Pune and Maharashtra | Security Agency & Bouncer Services in Pune \| R.G. Bouncer |
| `/services` | security services in Pune | professional bouncer services, bodyguard services | Security Services in Pune: Bouncers, Bodyguards \| R.G. |
| `/services/bouncer-services` (new) | bouncer services in Pune | professional bouncer services, bouncer security | Professional Bouncer Services in Pune \| R.G. Bouncer |
| `/services/personal-bodyguard` | bodyguard services in Pune | personal bodyguard services | Personal Bodyguard Services in Pune \| R.G. Bouncer |
| `/services/event-security` | event security services in Pune | event bouncers Pune | Event Security Services in Pune \| R.G. Bouncer |
| `/services/corporate-security` (new) | corporate security services in Pune | office and corporate event security | Corporate Security Services in Pune \| R.G. Bouncer |
| `/services/security-guard-services` (new) | security guard services in Pune | security guards for events and sites | Security Guard Services in Pune \| R.G. Bouncer |
| `/bouncer-services-in-warje-pune` (new) | bouncer services in Warje Pune | Warje, Kothrud, Karve Nagar, Bavdhan | Bouncer Services in Warje, Pune \| R.G. Bouncer |
| `/bouncer-services-in-pune` (new) | bouncer services in Pune | best bouncers in Pune | Bouncer Services in Pune: Trained Bouncers \| R.G. |
| `/security-agency-in-maharashtra` (new) | security agency in Maharashtra | bouncers in Maharashtra, Pune, Mumbai, Nashik | Security Agency in Maharashtra \| R.G. Bouncer & Bodyguard |
| `/about` | why choose R.G. Bouncer | why RG Bouncers is different | Why Choose R.G. Bouncer & Bodyguard in Pune |
| `/get-a-quote` | affordable bouncer service in Pune | affordable security service, free quote | Affordable Bouncer & Security Quote in Pune \| R.G. |

New service and location rows define the content targets. The three location pages and three new services are seeded as Draft only; publishing requires the owner to replace every `[required: ...]` marker with confirmed information. The copy is intentionally distinct by location to avoid near-duplicate doorway pages.

## Technical behavior

- Server-generated titles, descriptions, canonical URLs, Open Graph/Twitter tags and JSON-LD use published content, with item SEO before section/page SEO, defaults and content. Landing pages use item SEO, defaults, then their published title and intro.
- `/robots.txt` allows the public API required by the client app while disallowing the admin API and admin UI.
- The sitemap includes published indexable fixed pages, services, events, training/team pages and landing pages, with a stable URL order and a date-only `lastmod`.
- `npm run seo:apply` fills only empty SEO titles/descriptions for existing published fixed pages and existing service draft/published content. Use `npm run seo:apply -- --dry-run` to preview. It never replaces a non-empty editor value.
- Production redirects public page URLs to the configured site host and lowercase, slashless paths. `/api` and `/admin` are not redirected.
- The production HTML contains an `#seo-snapshot` with the same published heading, main copy, service/event/location links and FAQs shown on the corresponding client-rendered page. It remains visible while the client route loads, then React removes it after the route has rendered, avoiding a blank first paint without JavaScript.

The admin manages landing pages at `/admin/landing-pages`; public pages use `/<slug>`. Published-only services and FAQs are selected by content IDs. The public footer adds a Locations column only for published landing pages, and service details link to the published location pages. `npm run migrate:keyword-content` adds missing keyword drafts and safely backfills the About/quote fields on existing data. The migration is safe to run more than once.

The snapshot duplicates a limited set of public text in the initial HTML so crawlers and visitors without JavaScript can read it. This keeps the app client-rendered and avoids changing the public API, but the server snapshot and React page must continue to use the same published records and ordering. With JavaScript enabled, the snapshot stays on screen until the React route has an H1 and is no longer loading; without JavaScript it remains as the page content. The browser check in `scripts/seo-check.mjs` compares text visibility and SEO metadata with JavaScript enabled and disabled.

No PNG files are currently present in `client/public/service-art/`; when such art is added, the service detail renders a WebP source with its PNG fallback.
