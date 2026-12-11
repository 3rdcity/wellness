# Wellness Without Limits (WWL) website

Marketing site for Wellness Without Limits, a community-led wellness movement ("whole-person wellness: mind, body and soul"). Designed on a Claude design canvas, exported here as static HTML. The owner is Miguel (designer / comms). The next job is an **admin dashboard to manage posts, recipes and contact messages**.

## Current state

Static pages in `public/` + Netlify Functions (`netlify/functions/`) + Netlify Blobs storage. Admin panel at `/admin` (vanilla JS, no build step). See README.md for setup and layout.

- Content (posts, recipes, directory, nav) lives in Blobs store `content`, one JSON document per collection. It's seeded from `public/content/*.json` on first read. Messages are one blob each in store `messages`. Uploads in store `media`, served at `/media/<key>`.
- `public/js/site.js` renders live content into elements marked `data-wwl-render` and rebuilds menus marked `data-wwl-nav` / `data-wwl-footer-nav`. Static markup is the fallback, so keep it in sync with the look.
- `recipe.html` and `post.html` are templates served at `/recipes/:slug` and `/posts/:slug` (rewrites in netlify.toml). Use absolute paths (`/images/...`) in them.
- Validation for every field is in `netlify/lib/schema.mjs`. Add new fields there, in the admin form (`TYPES` in admin.js) and in the renderer.
- SEO: settings live in Blobs doc `seo` (defaults in `DEFAULT_SEO`, `netlify/lib/seo.js`). Posts and recipes have `seo_title`, `seo_description`, `seo_image` and `noindex`. `netlify/edge-functions/seo.js` injects tags server-side; keep `netlify/lib/seo.js` free of imports so it runs in both Deno (edge) and Node. `site.js` doesn't touch titles when the edge tags are present.
- Auth is a single shared `ADMIN_PASSWORD` env var. Per-person logins would be the next step if the team grows.

## Design system (match it exactly in the dashboard)

- Background `#F2FBF1`, light panel `#E4EFE3`, cards `#FFFFFF`, borders `#C9D6C9` / `#9DB8B4`
- Primary teal `#0E7C7B` (buttons, links, active states), dark `#2E3A38` / text `#1E2B2A`, muted text `#5F6B68`
- Recipe tile tones: light `#F3DDB8` on `#1E2B2A`; teal `#0E7C7B` on white; dark `#2E3A38` on white
- Fonts (Google Fonts): Marcellus (page titles), Bebas Neue (section headings, numbers), Archivo (sub-headings, buttons), Inter (body)
- Radii 12–18px on cards, pill buttons `999px`, 44px minimum touch targets
- Tone of copy: warm, plain, no jargon, short lines. "Connection before correction." No stigma or fear language

## Backend decision

Netlify-only (Functions + Blobs) was chosen with Miguel on 2026-11-30, since the site is already hosted on Netlify. Supabase, Wix and WordPress were considered.

## Known gaps (don't invent content to fill these; ask)

- The founders/team section was removed from About on request. Bring it back only once names, roles and a bio are supplied
- Contact email/phone/location (removed from the page for now)
- Article bodies and dates (the six seeded posts have none; their pages show a "coming soon" note)
- Social links are `#`. The brand doc lists Instagram, Facebook, LinkedIn, YouTube; the site icons show Twitter, Facebook, YouTube
- Brand doc asks for warm autumn tones (burnt orange, gold); the site is mint/teal. Don't change the palette unless asked
- The Directory page (`directory.html`) was rebuilt from the site's patterns since the original design wasn't in the export. Its copy and layout should be checked against the original design. It's hidden from the menu until switched on in Admin → Navigation
- recipes.html and every recipe-*.html page still have a "Share a recipe / Submit a recipe" band pointing to contact.html, though recipes were removed as a contact topic. Owner hasn't decided whether to keep it
- Image files `news-sleep.jpg` and `news-strength.jpg` have misleading names (see content/posts.json for which article uses which)

## Other apps in this repo

- `sendme/` is a separate project: the SendMe airtime / ZESA mobile web app, deployed as its own Netlify site (base directory `sendme`). It shares nothing with the WWL site. See `sendme/README.md`.
