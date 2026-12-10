# R.G. Bouncer & Bodyguard website

Public multi-page website, admin CMS and enquiry management. MERN.

## Sources of truth
1. `docs/PRD.md` decides behaviour, data and wording. Section 17 overrides earlier sections.
2. `docs/DESIGN.md` and `docs/design-reference/` decide homepage layout and style. The `hero.png` frame is primary; `current-site.png` shows the current build.
3. This file and the current phase prompt add implementation detail. If they conflict with the PRD, stop and ask.

Never edit `docs/PRD.md`. Never copy text or numbers from the image; its text is garbled.

## Stack
- JavaScript (no TypeScript), npm workspaces: `client/` and `server/`.
- Client: React, Vite, React Router, Tailwind CSS, Lucide icons, Manrope.
- Server: Express, Mongoose, Zod, express-session with connect-mongo, Cloudinary, Nodemailer (SMTP).
- Colours: wine #2A0D11, crimson #D62839, offwhite #F7F4F2, charcoal #1C1718, white.
- One origin in production: Express serves the API and `client/dist`. Use the Vite proxy in development.
- Folder layout as in PRD section 9.

## Rules that must always hold
- All admins are equal. No roles, no "super admin", no approval step, no public sign-up.
- Phone numbers, WhatsApp number, address and email come from `siteSettings`. Page copy comes from the database. Never hardcode them in React components or server messages.
- Public APIs return only published content. Never return drafts, leads or notes.
- Every admin route checks the session on the server. State-changing admin requests need a CSRF token.
- Activity logs never contain customer details, note text or search text.
- No invented claims, reviews, statistics or licence numbers. No generated people shown as the team or past work. Use plain placeholder blocks for missing photos.
- Secrets live in `.env`. Keep `.env.example` current and never commit `.env`.
- Do not build Version 2 or out-of-scope features (PRD section 2).

## Content model
- Records with drafts hold `status`, `draft`, `published`, `firstPublishedAt`.
- `slug` and `order` are top-level. Everything else editable, including `categoryId`, `serviceIds`, `featured` and item SEO, lives inside `draft` / `published`.
- `draft` is always a complete content object, never a partial patch. Editors load `draft`, or `published` if there is no draft.
- New item: status `Draft`, content in `draft`, `published` null.
- `hasUnpublishedChanges` is true only when status is `Published` and `draft` is not null.
- Publish: validate required fields, copy `draft` to `published` if a draft exists, clear `draft`, set `Published`, set `firstPublishedAt` once. Saving a draft stays lenient.
- Exceptions for `pages` and `homeContent`: PRD 17.13.

## Working method
- Plan first and show the plan before writing code.
- Do only the current phase.
- Add tests for every business rule you implement (Vitest, Supertest, mongodb-memory-server). Mock Cloudinary and email.
- Before finishing: run lint, tests and the client build. Fix failures.
- End with: what was built, how to run it, test results, and anything not done.
