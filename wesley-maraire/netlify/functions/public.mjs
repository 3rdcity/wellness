// GET /api/public — published content for the public pages.
//   ?include=publications,articles   (default: both)
//   &article=<slug>                   adds that article with its body
import { handle, json, error, readDoc } from "../lib/core.mjs";

const SECTIONS = ["publications", "articles"];

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
// Newest first. Items without a date/year sink to the bottom, then manual order.
const byYear = (a, b) => (b.year || 0) - (a.year || 0) || byOrder(a, b);
const byDate = (a, b) => {
  if (a.date !== b.date) {
    if (!a.date) return 1;
    if (!b.date) return -1;
    return a.date < b.date ? 1 : -1;
  }
  return byOrder(a, b);
};

const stripInternal = ({ status, order, created_at, updated_at, ...rest }) => rest;

export default handle(async (req) => {
  if (req.method !== "GET") return error(405, "Method not allowed.");
  const url = new URL(req.url);
  const include = (url.searchParams.get("include") || SECTIONS.join(","))
    .split(",").map((s) => s.trim()).filter((s) => SECTIONS.includes(s));
  const slug = url.searchParams.get("article");

  const out = {};
  for (const section of include) {
    let items = (await readDoc(section)).filter((x) => x.status === "published");
    if (section === "publications") items.sort(byYear);
    else {
      items.sort(byDate);
      items = items.map(({ body, ...a }) => ({ ...a, has_body: Boolean(body) }));
    }
    out[section] = items.map(stripInternal);
  }

  if (slug) {
    const articles = await readDoc("articles");
    const found = articles.find((a) => a.slug === slug && a.status === "published");
    out.article = found ? stripInternal(found) : null;
  }

  return json(out, 200, {
    // Browsers revalidate every time; the Netlify CDN keeps a copy until an
    // admin edit purges the "wm-content" tag.
    "Cache-Control": "public, max-age=0, must-revalidate",
    "Netlify-CDN-Cache-Control": "public, durable, s-maxage=600, stale-while-revalidate=60",
    "Netlify-Cache-Tag": "wm-content",
  });
});

export const config = { path: "/api/public" };
