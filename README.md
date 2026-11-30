# Wellness Without Limits website

The public site plus an admin panel at `/admin` for managing posts, recipes, the directory, contact messages and the site menu. It all runs on Netlify: static pages, Netlify Functions for the API, and Netlify Blobs for storage. No database or other service to sign up for.

## Setting it up on Netlify

1. Connect this repository to the Netlify site (Site configuration → Build & deploy → Link repository). `netlify.toml` already sets the publish folder (`public`) and functions folder.
2. Add the environment variables (Site configuration → Environment variables):
   - `ADMIN_PASSWORD` (required). The password for `/admin`. Use something long.
   - `SESSION_SECRET` (optional). A random string of 32+ characters. If you leave it out, one is derived from the password, so changing the password signs everyone out.
3. Deploy. Then go to `https://<your-site>/admin/` and sign in.

On the first request the content store is seeded from `public/content/*.json`, so the live site starts with the current six recipes, six posts and the menu. After that, the admin is the source of truth. Editing those JSON files later won't change the live site.

## What the admin does

| Section | What you can do |
| --- | --- |
| Posts | Create, edit, publish/unpublish, delete. Title, web address, tag, author, date, cover image + alt text, excerpt, Markdown body with preview, "homepage feature card" flag. |
| Recipes | Same CRUD. Category, photo or colour tile, time, yield, intro, ingredients, method steps, tip, "recipe of the week", "show on homepage". Reorder with the up/down arrows. |
| Directory | Listings with name, category (becomes a filter button), short and long description, location, website, email, phone, image, featured. |
| Messages | Inbox for the contact form. Filter by inbox/unread/archived and by topic, search, mark read/unread, archive, delete, reply by email. |
| Navigation | The top menu and footer "Quick link" column. Rename, reorder, add, remove, hide/show, open in new tab. |

Images uploaded in the admin are resized in the browser (max 2000px) and stored in Netlify Blobs, served from `/media/...`.

### The Directory page

`/directory.html` exists and shows published listings, but its menu link starts switched off. Add listings, check the page directly, then switch "Show in menu" on under Navigation when it's ready.

## How the public pages get their content

Each page still ships with its original static HTML. `public/js/site.js` fetches `/api/public` and swaps in live content wherever an element has `data-wwl-render`. If the API is down, the built-in markup stays.

- `/recipes/<slug>` and `/posts/<slug>` are single templates (`recipe.html`, `post.html`) filled from the data. The old `recipe-*.html` URLs redirect to the new ones.
- Public API responses are cached on Netlify's CDN and purged whenever something is saved in the admin.

## Running it locally

```bash
npm install
```

```bash
echo "ADMIN_PASSWORD=pick-a-local-password" > .env
```

```bash
npx netlify-cli dev
```

Then open http://localhost:8888 and http://localhost:8888/admin/. Local data lives in `.netlify/` (a sandbox, separate from the live site).

Tests for the validation rules:

```bash
npm test
```

## Layout

```
public/                 Everything that gets published
  *.html                Pages (index, about, recipes, contact, recipe, post, directory)
  admin/                Admin panel (index.html, admin.js, admin.css)
  js/site.js            Renders live content into the public pages
  js/vendor/            marked + DOMPurify, for Markdown posts
  content/*.json        Seed content (first deploy only) and offline fallback
  images/               Site photography
netlify/functions/      API: public, auth, admin, contact, upload, media
netlify/lib/            Shared code: storage, sessions, validation
tests/                  Unit tests for validation
docs/                   Client brand strategy
```

## Security notes

- Admin sessions are signed HttpOnly, SameSite=Strict cookies that last 12 hours. Every write also needs a custom request header, which blocks cross-site form attacks.
- Login is rate-limited (8 tries per 15 minutes per IP). The contact form has a honeypot and a limit of 5 messages per 10 minutes per IP.
- Uploads must be real JPG/PNG/WebP/GIF files under 4.5MB. SVG isn't accepted.
- Everything is validated on the server. Links only allow `/…`, `https://`, `mailto:` and `tel:`. Post Markdown is sanitised with DOMPurify before it's shown.
- `/admin` is `noindex` and has a strict Content Security Policy.
