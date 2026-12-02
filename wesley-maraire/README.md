# wesleymaraire.com

The public site plus an admin panel at `/admin` for managing publications, talks, teaching and news articles. It runs entirely on Netlify: static pages, Netlify Functions for the API, Netlify Blobs for storage. No database or other service to sign up for.

This folder is its own Netlify project. It lives inside the `wellness` repository for now, but nothing in it depends on the rest of the repo, so it can be moved to its own repository as-is.

## Setting it up on Netlify

1. Create a new Netlify site from this repository and set **Base directory** to `wesley-maraire`. Leave the build command empty. `netlify.toml` sets the publish folder (`public`), functions and edge functions.
2. Add environment variables (Site configuration → Environment variables):
   - `ADMIN_PASSWORD` (required). The password for `/admin`. Use something long.
   - `SESSION_SECRET` (optional). A random string of 32+ characters. Without it, one is derived from the password, so changing the password signs everyone out.
3. Deploy, then open `https://<your-site>/admin/` and sign in.
4. Point `wesleymaraire.com` at the site under Domain settings.

On the first request the content store is seeded from `public/content/*.json` (the two journal articles and the CLIMA fellowship story). After that the admin is the source of truth. Editing those JSON files later won't change the live site.

## What the admin does

| Section | What you can do |
| --- | --- |
| Dashboard | Counts of publications, talks, teaching and news (live vs draft), recently edited items, quick-add buttons. |
| Publications & talks | One list for all three kinds, with tabs and search. Add, edit, publish/unpublish, delete. **Fill from DOI** pulls title, authors, journal, volume and year from Crossref. Fields: type, title, authors, journal/host/institution, details, year, date or term, city, summary, link, open-access PDF, DOI, image + alt text. The house icon puts an item in "Latest work" on the homepage. Arrows reorder items within the same year. |
| News articles | Headline, web address, summary, category (Announcement / Media / Event), date, source, Markdown story with preview, tags, lead image with alt text and caption, an optional external link for coverage on other sites, search title/description with a Google preview. The star marks the one featured story. |

Everything starts as a draft until you press **Publish**. Images are resized in the browser (max 2000px) and stored in Netlify Blobs, served from `/media/...`.

## How the public pages get their content

Each page keeps its original static HTML. `public/js/site.js` fetches `/api/public` and swaps in live content wherever an element has `data-wm-render`:

- **Home**: "Latest work" cards (items marked for the homepage, with the All / Publications / Talks / Teaching filters; empty filters are hidden) and the two "From the project" news cards (featured first).
- **Publications**: the publications list, plus Talks & Events and Teaching sections, which only appear once they have entries.
- **News**: the featured story, and the "All updates" grid with working category filters.
- **`/news/<slug>`**: one template (`article.html`) for every story. `netlify/edge-functions/article-meta.js` writes the title, description, canonical and share tags into the HTML before it's sent, so Google and link previews see them. Unknown slugs return a real 404.
- `/sitemap.xml` is generated from the live articles.

If the API is down, the built-in markup stays.

## Forms

The contact form and the "updates" newsletter signup still use Netlify Forms, as before. After the first deploy, turn on form detection and email notifications under Site configuration → Forms.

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

Then open http://localhost:8888 and http://localhost:8888/admin/. Tests for the validation rules:

```bash
npm test
```

## Layout

```
public/                 Everything that gets published
  *.html                Pages (index, about, research, pluricarb, publications, news, contact, …)
  article.html          Template for /news/<slug>
  admin/                Admin panel (index.html, admin.js, admin.css)
  js/site.js            Renders live content into the public pages
  js/vendor/            marked + DOMPurify, for Markdown articles
  content/*.json        Seed content (first deploy only)
  images/               Site photography
netlify/functions/      API: public, auth, admin (incl. DOI lookup), upload, media, sitemap
netlify/edge-functions/ article-meta.js: SEO tags for news articles
netlify/lib/            Shared code: storage, sessions, validation
tests/                  Unit tests for validation
```

## Security notes

- Admin sessions are signed HttpOnly, SameSite=Strict cookies that last 12 hours. Every write also needs a custom request header, which blocks cross-site form attacks.
- Login is rate-limited (8 tries per 15 minutes per IP).
- Uploads must be real JPG/PNG/WebP/GIF files under 4.5MB. SVG isn't accepted.
- Everything is validated on the server. Links only allow `/…`, `https://`, `mailto:` and `tel:`. Article Markdown is sanitised with DOMPurify before it's shown.
- `/admin` is `noindex`, disallowed in robots.txt and has a strict Content Security Policy.

## Still to fill in before launch

- Placeholders in [square brackets] on About, Research and PluriCarb (positions, education, PluriCarb dates and outputs, Natural Resources description)
- Social links pointing to `#linkedin`, `#orcid`, `#scholar`, and the `#cv` download
- EU emblem and Horizon Europe funding statement with the grant number (required for MSCA-funded projects)
- Talks and teaching: the design had placeholder cards. They've been taken out; add the real ones in the admin and the sections appear
- A lead image for the CLIMA fellowship story (the design called for a photo of Wesley at CLIMA)
