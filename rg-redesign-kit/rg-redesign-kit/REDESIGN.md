# R.G. homepage redesign kit (version 2)

Run **Prompt B first** (it fixes a bug), then **Prompt A** (the redesign). Both are written for Codex.

## What is in this kit

- `docs/design-reference/`: frames from your video (`hero.png`, `section-two-dark.png`, `service-card-hover.png`, `section-transition.png`, `contact-sheet.png`) and `service-card-and-logo-preview.png`, a preview of the new service cards and the logo.

Copy both folders into your project's `docs/` folder.

## What you need to prepare

1. **Hero photo.** A wide photo (at least 1920 px wide) with the guard or team on the right third and empty space on the left. The hero uses it as a full background with a dark overlay. A busy event photo with other companies' logos still works under the overlay, but a clean photo looks much better.
2. **Nothing else.** You do not need any 3D model. Service cards use built-in 3D-style icons that the admin picks from a list. The admin can upload a photo (shown on hover) and, if you ever get real 3D icons, an optional custom icon image.
3. **Optional video** for the media band between About and Services. An MP4 or WebM under 25 MB, or a YouTube link.

---

## Prompt B: fix the "can't load this page" error on mobile

```text
GOAL
Find and fix the error that appears when a visitor taps "Learn more" on a service card on a phone ("We can't load this page"). Then add tests so it cannot return.

CONTEXT
Read AGENTS.md. Service cards link to /services/:slug (PRD section 4). The problem shows on mobile only.

DO
1. Reproduce with Playwright using device emulation (iPhone 13 and Pixel 7). Open the homepage, tap "Learn more" on each service card, and record the console errors, failed requests and final URL.
2. Check these likely causes in order and fix every one that applies:
   a. Absolute URLs. The client must never use http://localhost anywhere (links, API base URL, images). Use relative URLs, with the API at /api/v1 on the same origin. In Vite, set server.host to true and proxy /api to the Express server, so a phone on the same Wi-Fi can open http://<computer-IP>:5173 and load data. Production uses one origin.
   b. Direct navigation. Opening /services/:slug (a fresh page load, not a client-side click) must return the app, not a 404 or a blank error. Express needs a fallback that serves client/dist/index.html for every non-API, non-file route, and the Vite dev server must handle history fallback.
   c. Wrong link target. The card must link with the service's top-level slug. Check that the public API returns slug and the card does not build /services/undefined or use a draft or id value.
   d. Touch behaviour. The Learn more link must be visible and tappable without hover. On touch screens the first tap must navigate, not just trigger a hover state. Make the whole card a link (a stretched link on the "Learn more" anchor) with a minimum 44 px target.
   e. API errors. If /api/v1/public/services/:slug fails or returns 404 for a Published service, the page must show a friendly error with a retry button and a link home, never a blank screen.
3. Make the detail page robust: loading state, not-found page (HTTP 404 handled in the UI for unknown slugs), and error state.

DONE WHEN
Playwright tests at 390 px width pass for: (1) tapping Learn more on every published service from the homepage opens the right detail page; (2) loading /services/<slug> directly for every published service shows its title; (3) an unknown slug shows the not-found page; (4) no request goes to localhost or a hardcoded host. Report the root cause in one paragraph.
```

---

## Prompt A: homepage redesign

```text
GOAL
Redesign the public homepage to match the structure of the reference frames in docs/design-reference/ (framed page, notched panels, big headline hero, dark and cream panels), adapted to R.G. with a background photo in the hero. Keep every PRD content rule, data source and business rule. Change visuals and motion, plus the admin and data additions in step 14.

CONTEXT
Read AGENTS.md and open every image in docs/design-reference/ and docs/brand/ before writing markup. hero.png is the main layout reference. service-card-and-logo-preview.png shows the target service cards and logo. This brief supersedes the visual rules in PRD section 3 and docs/homepage-approved.png. It does not change PRD content, API shapes or business rules. Do not edit docs/PRD.md. Create docs/DESIGN.md with this design spec and update AGENTS.md "Sources of truth" item 2 to point to docs/DESIGN.md, docs/design-reference/ and docs/brand/.

DESIGN TOKENS
- Page background: cream gradient from #F7F4F2 to #F1E3DE.
- Frame and dark panels: #1A0B0E. Cards on dark: #2A0D11. Hairlines on dark: rgba(255,255,255,0.18).
- Cream panels: #F7F4F2 with a faint blush gradient in one corner.
- Accent: crimson #D62839 for buttons and numbers. On dark backgrounds use #FF6B75 for small accent text (contrast).
- Text on cream: #1C1718, muted #5C5254. Text on dark: #FFFFFF, muted rgba(255,255,255,0.78).
- Font: Manrope. Display headings weight 500 to 600, letter-spacing -0.03em, line-height 1.02. Eyebrows 13px uppercase weight 700, letter-spacing 0.14em. Body 17-18px / 1.6. Nothing under 15px except legal text.
- Radii: frame 32px, panels 28px, cards 22px, pills 999px.

SECTION ORDER (unchanged from PRD): hero, About, media band (the PRD "team approach" section), services, why R.G., gallery, how we work, FAQ, quote section, footer.

BUILD
1. Page frame: on desktop wrap the site in a #1A0B0E rounded frame with 16px padding. Every section is its own rounded panel inside the frame, with a 12px gap showing the frame. Mobile: frame padding 8px, panel radius 24px.
2. NotchCard: one reusable component using CSS mask with radial gradients, so a panel can have inverse-corner notches at top-left, top-right or bottom-right. Use it for the hero and the service number tabs. Fall back to plain rounded corners on mobile or without mask support.
3. Logo: use docs/brand/logo-mark.svg (RG letters in a shield) with the text "R.G. Bouncer & Bodyguard" in the header, footer, admin login and admin sidebar. Copy docs/brand/favicon.svg to client/public/favicon.svg and add a 512 px PNG for icons. A logo uploaded in settings (logoMediaId) overrides the bundled mark; if none is set, use the bundled mark.
4. Header, in the hero's frame notches: top-left notch holds the logo; the centre has a white pill nav with Home, About, Services, Events, Training, Team, Contact (dark text); the top-right notch holds a crimson "Book Security" pill. Sticky on scroll. Mobile: logo, a Call button and a menu button opening a full-screen wine menu.
5. Hero, same structure as hero.png but with a photo background:
   - A NotchCard about 88vh tall (min 560px, max 760px) filled by the hero photo from homeContent (object-fit: cover). Overlay: linear-gradient(90deg, rgba(26,11,14,0.92) 0%, rgba(26,11,14,0.70) 40%, rgba(26,11,14,0.15) 75%) plus a bottom fade. Photo focus is a setting (left, centre, right; default right).
   - Left column: eyebrow, then the headline at 72-96px in white on two lines ("Stand easy." / "We've got the door."), with a small inline rounded chip containing the logo mark at the start of line two, like the reference. Below it a hairline rule, then the paragraph, then two buttons only: "Call Us" (crimson, tel:) and "WhatsApp Us" (white outline, wa.me, creates no lead).
   - Bottom-right notch: a compact "Call now" chip with phone 1 from settings.
   - If no photo is set, show a wine gradient with a subtle pattern, never an empty box.
6. About (dark panel): large heading from the API on the left, hairline rule, short paragraph and "About R.G." link with a circled arrow on the right. Below it, a marquee of bordered rounded boxes with the event categories from the API (for example Weddings, Corporate, Concerts). No client logos and no invented clients. Slow auto-scroll, pause on hover, static and wrapped under reduced motion.
7. Media band (cream panel), always shown, between About and Services: heading and a one-line paragraph from homeContent, then a wide rounded media area (16:9, radius 28px, max height 560px) that shows what the admin chose:
   - image: the chosen photo.
   - video: an uploaded MP4 or WebM, autoplay, muted, loop, playsinline, with a poster image and a visible pause and play button. Under reduced motion show the poster with a play button instead of autoplaying.
   - youtube: a thumbnail with a play button; load the youtube-nocookie.com iframe only after a click.
   - nothing chosen: a designed wine panel with the large logo mark and the heading, never hidden.
8. Services (dark panel): heading, rule, short paragraph, "All services" link, then a 3-column grid of up to six cards (PRD 17.8; the seventh and later services appear only on /services). Each card is one link target (a stretched link on the "Learn more" anchor). Structure, top to bottom:
   - a "/ 01" number tab in a notch;
   - a 3D-style icon tile (76px, rounded square, crimson gradient, inner highlight, soft glow, white Lucide icon) chosen by the service's iconKey. If the service has iconMediaId, show that image instead of the tile;
   - the title, 23px weight 700;
   - the short description (shortDescription), 2 to 3 lines, 16px;
   - a "Learn more →" link at the bottom in #FF6B75.
   Hover or keyboard focus (pointer devices only): the cover photo fades in behind the card (opacity and scale 1.06 to 1 over 400ms) under an overlay gradient from rgba(26,11,14,0.55) to rgba(26,11,14,0.93); the icon tile shrinks to 56px; the short description is replaced by the longer cardParagraph; the "Learn more" link becomes a crimson pill button. With no cover photo, use a wine gradient instead.
   Touch screens: no hover state. Always show the resting layout, with the Learn more link visible and the whole card tappable (minimum 44px target).
   Service detail page hero: the cover photo, else the first gallery photo, else a wine panel with the icon shown large.
9. Why R.G. (cream panel): four cards with notched number tabs, 56px icon tiles in the same style, 20px titles, 16px text.
10. Gallery (dark panel, hidden when empty per PRD 17.11): staggered masonry grid, category filter pills, "View all events" link.
11. How we work (cream panel): four steps with 64px numbered circles on a connecting line that draws in on scroll.
12. FAQ (dark panel, hidden when none are published) and the compact quote section (cream panel). Quote section size targets: panel padding 56px desktop and 28px mobile; section height at most 520px at 1440px width; left dark card about 38% wide with heading 30px, compact address and phone rows 44px tall, and Call and WhatsApp buttons; right white card with padding 28px, heading "Get a Quote" 28px with one line of text, a two-column field grid with 14px gaps, inputs 44px tall, labels 14px weight 600, the message box 3 rows (about 88px), a 13px privacy note, and 48px buttons. Mobile: single column, the dark card becomes a compact block above the form. Keep the five PRD fields. Hide the spam-trap field completely (off-screen, aria-hidden="true", tabindex="-1", autocomplete="off"). Remove the separate call-to-action band above the quote section.
13. Footer (dark panel): four even columns, links 16px, logo mark, Call button. Keep the sticky mobile bottom bar with Call and WhatsApp, the floating WhatsApp button on desktop, and all PRD rules (published content only, settings-driven phone numbers, no invented claims).
14. Data and admin changes:
   a. homeContent hero: photo (media ID) and photoFocus ("left" | "center" | "right"). Remove any photoStyle field left from earlier work.
   b. homeContent mediaBand: heading, paragraph, mediaType ("image" | "video" | "youtube"), imageMediaId, videoMediaId, posterMediaId, youtubeUrl. Validate that youtubeUrl is a youtube.com or youtu.be link and extract the video ID. Show only the fields for the chosen type in /admin/homepage, with a preview.
   c. Media library: accept MP4 and WebM as well as JPEG, PNG and WebP. Verify by file signature, limit video to 25 MB, upload to Cloudinary as resource_type video (use f_auto,q_auto delivery), delete with the matching resource_type, and add an image/video filter. Count the new fields (hero photo, media band media and poster) in the PRD 17.5 in-use check.
   d. services (draft and published objects): add iconKey (one of: ticket, star, users, door-open, shield-check, user-round, radio, shield, lock, siren, megaphone, camera, eye, key-round, briefcase, bell; default by slug: event-security ticket, vip-protection star, crowd-control users, door-security door-open, womens-security shield-check, personal-bodyguard user-round, security-equipment radio, anything else shield), cardParagraph (hover text, up to 220 characters, optional; if empty use the first 220 characters of description cut at a word boundary), iconMediaId (optional image that replaces the tile). Keep shortDescription (recommend up to 110 characters, with a counter) and coverMediaId. Remove cardStyle if it exists from earlier work. Publishing never requires a photo.
   e. Admin service editor: a "Card" box with a visual icon picker, short description with counter, hover paragraph with counter, cover photo picker (label it "Photo shown on hover and on the service page"), optional custom icon upload, and a live card preview with a hover toggle.
   f. Seed a seventh service "Security Equipment" (slug security-equipment, order 7, Published, shortDescription "Ask us about security equipment for your event.", neutral description with no specific claims, iconKey radio). Write an idempotent migration for existing databases: add the new fields with their defaults, keep existing cover photos, and insert the seventh service only if that slug does not exist.
   g. Update docs/DATABASE.md, docs/API.md and docs/DESIGN.md.
15. Motion (pointer devices only, all off under prefers-reduced-motion): smooth scrolling with Lenis (disabled on touch devices); panels fade and rise 24px on entry with a very slight perspective tilt (rotateX up to 2 degrees) easing to flat; headline words reveal with a staggered mask, 60ms apart; animate only transform and opacity. Use Framer Motion and Lenis only. No custom cursor.

DONE WHEN
Playwright screenshots at 1440, 1280, 768 and 390 px match the reference in structure and rhythm, show no horizontal scrolling and no text under 15px (except legal text), and the spam-trap field is invisible. The quote section is at most 520px tall at 1440px. Tests cover: both hover and touch card behaviour, the services card icon fallback, the hover paragraph fallback, the media band in all four modes (image, video, youtube, empty), video upload validation, deleting a media file used by the media band (blocked with 409), and the seventh service appearing on /services and in the quote form but not in the homepage grid. Reduced-motion mode shows the same layout without animation. Lint, tests and the build pass. Report Lighthouse accessibility and performance scores for the homepage on mobile.
```
