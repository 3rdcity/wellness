# Wellness Without Limits (WWL) website

Marketing site for Wellness Without Limits, a community-led wellness movement ("whole-person wellness: mind, body and soul"). Designed on a Claude design canvas, exported here as static HTML. The owner is Miguel (designer / comms). The next job is an **admin dashboard to manage posts, recipes and contact messages**.

## Current state

Plain static site. No build step, no framework, no backend.

```
index.html            Home: hero, pillars marquee, about, CTA band, articles ("Learn from the experts" + "Latest conversations"), recipe row, footer
about.html            Mission, values, 12 focus areas, how we do it, team (founder names are [placeholders])
recipes.html          Featured recipe + filterable grid (vanilla JS, data-filter / data-cat)
recipe-*.html         6 recipe pages, one per recipe, same template (hero, method, ingredients card, tip, more recipes)
contact.html          Topics + contact form (front-end only; see below)
images/               All images. Photos named wwl-<number>.jpg are the client's event photography
content/recipes.json  All recipe content as data (source of truth for the 6 recipe pages)
content/posts.json    The 6 articles shown on the homepage. Titles only: body, date are null. No post pages exist yet
docs/brand-strategy.txt  Client's brand strategy (tone, values, pillars, audience). Read it before writing copy
```

Every page repeats the same nav, footer and `<style>` block inline. Styles are inline `style=""` attributes, with a small shared `<style>` in each `<head>` for responsive rules (attribute selectors like `[style*="grid-template-columns: repeat(3"]`). If you move to templates, keep the visual output identical.

## Design system (match it exactly in the dashboard)

- Background `#F2FBF1`, light panel `#E4EFE3`, cards `#FFFFFF`, borders `#C9D6C9` / `#9DB8B4`
- Primary teal `#0E7C7B` (buttons, links, active states), dark `#2E3A38` / text `#1E2B2A`, muted text `#5F6B68`
- Recipe tile tones: light `#F3DDB8` on `#1E2B2A`; teal `#0E7C7B` on white; dark `#2E3A38` on white
- Fonts (Google Fonts): Marcellus (page titles), Bebas Neue (section headings, numbers), Archivo (sub-headings, buttons), Inter (body)
- Radii 12–18px on cards, pill buttons `999px`, 44px minimum touch targets
- Tone of copy: warm, plain, no jargon, short lines. "Connection before correction." No stigma or fear language

## Task: admin dashboard

Build an admin area where Miguel (and later the WWL team) can:

1. **Posts**: create, edit, publish/unpublish, delete articles. Fields: title, slug, tag (Health, Movement, Mind, Nutrition), author, date, cover image + alt text, excerpt, body (rich text or markdown), featured flag (homepage feature cards vs "Latest" list). Posts also need a public **post page template** (like the recipe pages) and the homepage article sections should read from the data.
2. **Recipes**: same CRUD for recipes using the shape in `content/recipes.json` (title, slug, category Breakfast/Mains/Snacks/Drinks, image or tile tone, time, yield, intro, ingredients list, method steps, tip, featured). `recipes.html`, the recipe pages and the homepage recipe row should all render from the data, so adding a recipe in the dashboard puts it on the site.
3. **Messages**: an inbox for the contact form. List, read, mark read/unread, archive, delete, filter by topic (Joining the community, Partnerships & workplace wellness, Expert voices, Sharing my story, Something else). The form in `contact.html` currently only shows a thank-you; it has a `data-endpoint` hook ready.

Requirements:
- Login required. Only admins see the dashboard. Never expose write keys in public pages.
- Image upload for post covers and recipe photos.
- Dashboard uses the same look as the site (colours/fonts above). Works on a phone.
- Public pages stay fast and keep their current look.

## Open decision: ask Miguel before building

The backend is not chosen yet. Present the options briefly and let him pick:
- **Supabase** (Postgres + auth + storage, free tier): keeps this static site, adds `admin/` pages. Good fit for this repo as-is.
- **Wix** (CMS collections + forms inbox): Miguel has shipped a client site this way before (Claude designs moved into Wix). Built-in admin, but the site gets rebuilt in Wix.
- **WordPress**: custom theme with post types for Recipes, built-in admin, a forms plugin for messages.
- A static-site CMS (e.g. Decap) is fine for posts/recipes but needs a separate service for messages.

Also confirm where the site will be hosted, since that affects the choice.

## Known gaps (don't invent content to fill these; ask)

- Founder names, roles and bio on About ([bracketed] placeholders)
- Contact email/phone/location (removed from the page for now)
- Article bodies and dates
- Social links are `#`. The brand doc lists Instagram, Facebook, LinkedIn, YouTube; the site icons show Twitter, Facebook, YouTube
- Brand doc asks for warm autumn tones (burnt orange, gold); the site is mint/teal. Don't change the palette unless asked
- A Directory page exists in the design but is hidden; it's not in this export
- recipes.html and every recipe-*.html page still have a "Share a recipe / Submit a recipe" band pointing to contact.html, though recipes were removed as a contact topic. Owner hasn't decided whether to keep it
- Image files `news-sleep.jpg` and `news-strength.jpg` have misleading names (see content/posts.json for which article uses which)
