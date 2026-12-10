# R.G. homepage redesign kit

Style reference: the "framed, notched panels" website from your video (frames in `docs/design-reference/`).
Take its layout, rhythm and motion. Do not copy its logo, text, 3D objects or icons.

## Before you run the Codex prompt

1. Copy the `docs/design-reference/` folder into your project.
2. Hero photo: you need a transparent PNG or WebP of one guard in a suit, three-quarter pose, about 1600 px tall.
   - Best: a 15-minute shoot against a plain wall, then remove the background (remove.bg or Photoshop).
   - Do not use a crowded event photo. The current hero shows other companies' logos (GCC and sponsors).
   - Do not use an AI-generated face as your team.
3. Service card art: each service can show either a 3D icon or a photo (the admin chooses per service). Generate the 7 matching 3D icons with the image prompt below, and upload each as that service's card icon in the admin. Services you prefer to show with a photo need a cover photo instead.

## Image prompt: 3D service icons (generate one per object, same style)

```text
Glossy 3D render of [OBJECT], centred, on a fully transparent background, no text, no logo, no floor shadow.
Materials: brushed silver metal and polished crimson red enamel (#D62839) with small matte black details.
Soft studio lighting, subtle reflections, rounded chunky shapes, slightly toy-like, high detail, square 1024 x 1024, PNG with alpha.
Same camera angle (front, tilted slightly down) and same lighting for every icon in the set.
```

Objects, in service order:
1. Event Security: a velvet rope on two silver stanchion posts, crimson rope
2. VIP Protection: a silver star-shaped VIP badge on a crimson ribbon
3. Crowd Control: a silver crowd-control barrier with crimson reflector stripes
4. Door Security: a silver door with a crimson door handle and a small lock
5. Women's Security: a silver shield badge with a plain female head-and-shoulders silhouette
6. Personal Bodyguard: a security earpiece with a coiled crimson wire
7. Security Equipment: a silver handheld metal-detector wand with a crimson grip

## Codex prompt: homepage redesign (run after Prompts 1 to 4 pass)

```text
GOAL
Redesign the look of the public homepage to match the reference frames in docs/design-reference/ (framed, notched panels; cream hero card; dark sections; 3D-icon service cards that flood crimson on hover). Keep every content rule, data source and section from the PRD. Change visuals and motion only, plus one small admin field described in step 12.

CONTEXT
Read AGENTS.md and open every image in docs/design-reference/ before writing markup. hero.png is the main reference. current-site.png is the current build. This brief supersedes the visual rules in PRD section 3 and docs/homepage-approved.png. It does not change PRD content, section order, API shapes or business rules. Do not edit docs/PRD.md. Create docs/DESIGN.md with this design spec and update AGENTS.md "Sources of truth" item 2 to point to docs/DESIGN.md and docs/design-reference/.

DESIGN TOKENS
- Page background: cream gradient from #F7F4F2 to #F1E3DE.
- Frame and dark panels: #1A0B0E. Cards on dark: #2A0D11. Hairlines on dark: rgba(255,255,255,0.18).
- Cream panels: #F7F4F2 with a soft warm blush gradient in one corner.
- Accent: crimson #D62839 for buttons, hover flood and numbers. On dark backgrounds use #FF6B75 for small accent text (contrast).
- Text on cream: #1C1718, muted #5C5254. Text on dark: #FFFFFF, muted rgba(255,255,255,0.72).
- Font: Manrope. Display headings weight 500, letter-spacing -0.03em, line-height 1.02. Eyebrows 13px uppercase weight 700, letter-spacing 0.14em. Body 18px / 1.65. Nothing under 15px except legal text.
- Radii: frame 32px, panels 28px, cards 20px, pills 999px.

BUILD
1. Page frame: on desktop wrap the whole site in a #1A0B0E rounded frame with 16px padding. Every section is its own rounded panel inside the frame, with a 12px gap showing the frame. On mobile the frame padding is 8px and panel radius 24px.
2. Notched panels: build one reusable NotchCard component using CSS mask with radial gradients so a panel can have inverse-corner notches at top-left, top-right or bottom-right. Use it for the hero, the service number tabs and the bottom-right hero notch. Fall back to plain rounded corners on mobile or if masks are unsupported.
3. Header (inside the frame's top edge, in the hero's notches): top-left notch holds the logo and "R.G. Bouncer & Bodyguard"; centre holds a pill nav with Home, About, Services, Events, Training, Team, Contact; top-right notch holds a crimson "Book Security" pill. Sticky on scroll. Mobile: logo, Call button and a menu button opening a full-screen wine menu.
4. Hero (cream NotchCard, min-height about 640px desktop):
   - Left: eyebrow, then the headline from the API at 72-96px. If the headline contains a sentence break, put each sentence on its own line, and place a small rounded-square shield icon chip inline between words like the reference. Below it a hairline rule, the paragraph, and the two buttons only: "Call Us" (tel:) and "WhatsApp Us" (wa.me, no lead).
   - Right: the hero photo large, overlapping the panel edge slightly, over three stacked translucent rounded "sheets" in wine, crimson and silver that float with a slow 6s ease-in-out loop. The photo moves a few pixels with the pointer (parallax, desktop only).
   - Hero photo style is a setting: "cutout" (transparent PNG shown as is) or "framed" (rounded-rectangle mask with the layered sheets behind). Default "framed".
   - The bottom-right notch holds a compact "Call now" chip with phone 1 from settings.
   - Remove the separate "Trained Personnel" glass card from the hero. Show that text as a small tag on the photo.
5. About (dark panel): large heading from API left, hairline rule, short paragraph and "About R.G." link with a circled arrow right. Below, a marquee of bordered rounded boxes with event types from the event categories API (for example Weddings, Corporate events, Concerts). No client logos and no invented clients. Auto-scrolls slowly, pauses on hover, static and wrapped under reduced motion.
6. Team approach (cream panel): heading and paragraph, wide rounded photo. If there is no photo, hide the whole section.
7. Services (dark panel): heading, rule, paragraph, "All services" link. Then a 3-column grid of up to six cards (PRD 17.8; the seventh and later services appear only on /services). Each card is a NotchCard with a "/ 01" tab in the notch and the title centred at the bottom at 22px. The card art depends on the service's `cardStyle`:
   - "icon": the 3D icon (iconImage) centred with object-fit: contain on a soft radial glow over the dark card. If no icon is uploaded, show a built-in Lucide icon chosen by slug, large with a crimson stroke, on the same glow: event-security Ticket, vip-protection Star, crowd-control Users, door-security DoorOpen, womens-security ShieldCheck, personal-bodyguard UserRound, security-equipment Radio, anything else Shield.
   - "photo": the cover photo fills the card (object-fit: cover) with a dark gradient at the bottom for the title. If the service has no cover photo, fall back to the "icon" style.
   On hover or keyboard focus the card floods crimson over 250ms, the art fades out, and the short description plus a "Learn more" link fade in. On touch screens the description is always visible below the title and no flood is used. Cards link to /services/:slug. Service detail hero: the cover photo, else the first gallery photo, else a wine panel with the icon shown large.
8. Why R.G. (cream panel): four cards with notched number tabs, 56px icon circles, 20px titles, 16px text.
9. Gallery (dark panel, hidden when empty per PRD 17.11): staggered masonry grid, filter pills, "View all events" link.
10. How we work (cream panel): four steps with 64px numbered circles on a connecting line, drawn in as it scrolls into view.
11. FAQ (dark panel, hidden when none are published) and Quote section (cream panel): left dark NotchCard with the heading, address, phones, and Call and WhatsApp buttons; right white form card with the five PRD fields. Remove the separate call-to-action band above the quote section, because its heading duplicates the quote card. Footer: dark panel, four even columns, links 16px.
12. Admin: add `photoStyle` ("cutout" | "framed") to the homeContent hero draft and published objects. Add a select to the /admin/homepage hero editor, update docs/API.md, and add a test.
13. Motion (pointer devices only; everything off under prefers-reduced-motion):
   - Smooth scrolling with Lenis. Disable it on touch devices.
   - Panels fade and rise 24px as they enter the viewport, with a very slight perspective tilt (rotateX up to 2 degrees) easing to flat.
   - Headline words reveal with a staggered mask, 60ms apart.
   - Animate only transform and opacity. No layout-shifting animation. Use Framer Motion and Lenis only.
   - Optional custom cursor: a 12px dot that grows to 48px with "View" over cards. Hide it on touch and keep the normal cursor visible for text inputs.
14. Keep: sticky mobile bottom bar with Call and WhatsApp, floating WhatsApp button on desktop, and all PRD rules (published content only, settings-driven phone numbers, no invented claims).
15. Fix: the quote form currently shows a visible "Website" field. That is the spam-trap field. Hide it off-screen with aria-hidden="true", tabindex="-1" and autocomplete="off" so real visitors never see it. Keep the server behaviour.
16. Service card art options and a seventh service (data, admin, seed). In the services draft and published objects add `cardStyle` ("icon" | "photo", default "icon") and `iconMediaId` (nullable). `coverMediaId` stays as the photo. Rules: the media in-use check (PRD 17.5) must include iconMediaId; publishing with cardStyle "photo" requires coverMediaId; "icon" has no requirement because a fallback icon exists. Admin service editor: a "Card style" choice (3D icon or Photo), a media picker for "Card icon (square PNG or WebP with transparent background)", the existing cover photo picker, and a live card preview that follows the choice and shows the hover state. The public API returns cardStyle and both resolved images. Seed: add a seventh service "Security Equipment" (slug security-equipment, order 7, Published, shortDescription "Ask us about security equipment for your event.", neutral description with no specific claims, cardStyle "icon"); the existing six get cardStyle "icon". Write an idempotent migration script that adds the new fields to existing services (cardStyle "icon", iconMediaId null, keeping any coverMediaId) and inserts the seventh service only if no service with that slug exists. Update docs/DATABASE.md, docs/API.md and docs/DESIGN.md. Add tests: both card styles render; a photo-style service without a cover falls back to the icon style; deleting a photo that is used as a card icon is blocked with 409; the seventh service appears on /services and in the quote form dropdown but not in the homepage grid.

DONE WHEN
Playwright screenshots at 1440, 1280, 768 and 390 px match the reference in layout and rhythm, show no horizontal scrolling and no text under 15px (except legal text), and the honeypot is invisible. Reduced-motion mode shows the same layout with no animation. Lint, tests and the build pass. Report the Lighthouse accessibility and performance scores for the homepage on mobile.
```
