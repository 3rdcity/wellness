// GET /api/public — published content for the public pages.
//   ?include=nav,posts,recipes,directory,seo  (default: nav,posts,recipes)
//   &post=<slug>                          adds that post with its body
import { handle, json, error, readDoc } from "../lib/core.mjs";
import { mergeSeo } from "../lib/seo.js";

const PUBLIC_SECTIONS = ["nav", "posts", "recipes", "directory", "seo"];

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const byDateThenOrder = (a, b) => {
  if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (a.date && !b.date) return -1;
  if (!a.date && b.date) return 1;
  return byOrder(a, b);
};

const stripInternal = ({ status, order, ...rest }) => rest;

export default handle(async (req) => {
  if (req.method !== "GET") return error(405, "Method not allowed.");
  const url = new URL(req.url);
  const include = (url.searchParams.get("include") || "nav,posts,recipes")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => PUBLIC_SECTIONS.includes(s));
  const postSlug = url.searchParams.get("post");

  const out = {};
  for (const section of include) {
    const doc = await readDoc(section);
    if (section === "nav") {
      out.nav = doc;
      continue;
    }
    if (section === "seo") {
      out.seo = mergeSeo(doc);
      continue;
    }
    let items = doc.filter((x) => x.status === "published");
    items.sort(section === "posts" ? byDateThenOrder : byOrder);
    if (section === "posts") items = items.map(({ body, ...p }) => ({ ...p, has_body: Boolean(body) }));
    out[section] = items.map(stripInternal);
  }

  if (postSlug) {
    const posts = await readDoc("posts");
    const post = posts.find((p) => p.slug === postSlug && p.status === "published");
    out.post = post ? stripInternal(post) : null;
  }

  return json(out, 200, {
    // Browsers revalidate every time; the Netlify CDN keeps a copy until an
    // admin edit purges the "wwl-content" tag.
    "Cache-Control": "public, max-age=0, must-revalidate",
    "Netlify-CDN-Cache-Control": "public, durable, s-maxage=600, stale-while-revalidate=60",
    "Netlify-Cache-Tag": "wwl-content",
  });
});

export const config = { path: "/api/public" };
