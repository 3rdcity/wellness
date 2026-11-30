// Writes each page's SEO tags (title, description, canonical, Open Graph,
// Twitter, robots, verification codes and schema.org JSON-LD) into the HTML
// before it leaves Netlify, so search engines and link previews see them
// without running JavaScript. If anything fails, the page is served as is.
import { buildMeta, injectMeta, pageKeyForPath } from "../lib/seo.js";

export default async (req, context) => {
  const url = new URL(req.url);
  const res = await context.next();
  if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return res;

  let kind = "page", pageKey = null, slug = null;
  const recipe = url.pathname.match(/^\/recipes\/([^/]+)\/?$/);
  const post = url.pathname.match(/^\/posts\/([^/]+)\/?$/);
  if (recipe) { kind = "recipe"; slug = decodeURIComponent(recipe[1]); }
  else if (post) { kind = "post"; slug = decodeURIComponent(post[1]); }
  else { pageKey = pageKeyForPath(url.pathname); if (!pageKey) return res; }

  let data;
  try {
    const api = new URL("/api/public", url.origin);
    api.searchParams.set("include", kind === "recipe" ? "seo,recipes" : "seo");
    if (kind === "post") api.searchParams.set("post", slug);
    const r = await fetch(api, { headers: { accept: "application/json" } });
    if (!r.ok) return res;
    data = await r.json();
  } catch {
    return res;
  }

  const item = kind === "recipe" ? (data.recipes || []).find((x) => x.slug === slug) || null
    : kind === "post" ? data.post || null : null;
  const meta = buildMeta({ kind, pageKey, item, seo: data.seo, requestUrl: req.url });
  const html = injectMeta(await res.text(), meta);

  const headers = new Headers(res.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  headers.set("netlify-cdn-cache-control", "public, durable, s-maxage=600, stale-while-revalidate=60");
  headers.set("netlify-cache-tag", "wwl-content");
  if (meta.noindex) headers.set("x-robots-tag", "noindex");
  return new Response(html, { status: meta.notFound ? 404 : res.status, headers });
};

export const config = {
  path: [
    "/", "/index.html",
    "/about", "/about.html",
    "/recipes", "/recipes.html",
    "/contact", "/contact.html",
    "/directory", "/directory.html",
    "/recipes/*", "/posts/*",
  ],
  cache: "manual",
  onError: "bypass",
};
