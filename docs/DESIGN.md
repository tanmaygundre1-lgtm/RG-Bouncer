# Public website visual design

This design brief controls the public site's visual layout and motion. PRD behavior, wording, content order, API shapes and publishing rules continue to control product behavior. Reference frames belong in `docs/design-reference/`; `hero.png` is the primary visual reference and `current-site.png` is the current-state comparison.

## Palette and type

- Page background: warm cream gradient from `#F7F4F2` to `#F1E3DE`.
- Frame and dark panels: `#1A0B0E`; dark cards: `#2A0D11`; dark hairlines: `rgba(255,255,255,.18)`.
- Cream panels use `#F7F4F2` with a restrained blush gradient.
- Crimson accent: `#D62839`; small accent text on dark: `#FF6B75`.
- Cream text: `#1C1718`; muted cream text: `#5C5254`; dark text: white with muted text at 72% white.
- Manrope. Display headings use weight 500, `-0.03em` tracking and 1.02 line height. Eyebrows use 13px uppercase, weight 700 and `0.14em` tracking. Body text is 18px/1.65; type stays at least 15px except legal text.
- Frame radius 32px, panels 28px, cards 20px and pills fully rounded.

## Frame and panels

On desktop, a 16px padded, rounded dark frame surrounds the page. Sections sit in separate rounded panels with 12px of frame visible between them. Mobile frame padding is 8px and panel radius is 24px.

Use a reusable notched panel made with radial-gradient CSS masks. It supports inverse corner notches at the top-left, top-right or bottom-right, with plain rounded-corner fallback on mobile or when masks are unsupported.

## Header and hero

The header sits inside the frame at the top of the hero: brand at upper left, centered pill navigation, and a crimson Book Security pill at upper right. It stays sticky. Mobile uses brand, a call action and a full-screen navigation menu.

The cream hero panel is about 640px tall on desktop. Use the API headline, eyebrow, paragraph, Call Us and WhatsApp Us actions, and the API hero photo. The photo uses a `framed` or `cutout` style setting and a three-sheet wine/crimson/silver backdrop. The sheets float slowly; pointer parallax applies only on desktop. The bottom-right notch contains a Call now chip using phone 1 from settings. The info-card title appears as a small photo tag.

## Homepage sections

Keep the PRD section order and content sources.

- About uses a dark panel with an API heading, text, link and a slow marquee of categories from published events. Pause the marquee on hover; under reduced motion show a static wrapped list.
- Team approach uses a cream panel and hides when there is no photo.
- Services use a dark panel and a three-column desktop grid of at most six homepage services (two columns on tablet, one on mobile, 20px gaps). Cards use a 22px radius, subtle border, 24px padding, and a 260px minimum height. The top row pairs a 52px crimson-tinted Lucide icon tile with a `/ 01` index. The lower block shows a 24px title, a two-line short description, and a 15px+ Learn more link. On fine-pointer hover or keyboard focus, an editable background fades in under a crimson-to-dark overlay, the long card paragraph replaces the short copy in the same grid cell, and the CTA becomes a glass pill. Touch keeps the resting state and the whole card is a link. Backgrounds fall back from the homepage override to the service cover and then a wine-to-crimson gradient. Service-detail heroes use the matching service PNG centered over the cover photo or wine panel.
- Why R.G. uses four cream cards with notched number tabs, fixed 56px icon circles, 20px headings and 16px copy.
- Gallery uses a dark panel, staggered masonry layout and category filter pills; hide it when empty.
- How we work uses four cream steps with 64px numbered circles on a connecting line.
- FAQ and quote use dark and cream panels respectively. The quote contains the existing five-field form. The quote panel does not have a separate duplicate contact band.
- Footer is a dark panel with a `1.4fr 1fr 1fr 1.2fr` grid on desktop, two columns on tablet and one on mobile, with 40px gaps. Its logo mark is 48px high and never overlaps the brand name or links.

## Motion and access

Use Framer Motion and Lenis only. Lenis smooth scrolling is for pointer devices and disabled on touch. Panels fade/rise 24px with up to 2 degrees of perspective tilt, easing to flat as they enter view. Headline words reveal with 60ms staggering. Animate transform and opacity only. Respect `prefers-reduced-motion` by removing all motion while preserving the same layout. Any custom cursor stays hidden on touch and inputs retain the normal pointer.

Keep settings-driven contact details, published-only content, approved photography and all PRD constraints. The spam-trap input stays offscreen with `aria-hidden`, negative tab order and autocomplete disabled.
