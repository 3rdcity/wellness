// Writes each news article's title, description, canonical link and share tags
// into /news/<slug> before it leaves Netlify, so Google and link previews see
// them without running JavaScript. Unknown or unpublished slugs get a 404.
// If anything fails, the page is served unchanged.
const SITE = "https://wesleymaraire.com";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export default async (req, context) => {
  const url = new URL(req.url);
  const m = url.pathname.match(/^\/news\/([^/]+)\/?$/);
  const res = await context.next();
  if (!m || !res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return res;
  const slug = decodeURIComponent(m[1]);

  let article;
  try {
    const api = new URL("/api/public", url.origin);
    api.searchParams.set("include", "none");
    api.searchParams.set("article", slug);
    const r = await fetch(api, { headers: { accept: "application/json" } });
    if (!r.ok) return res;
    article = (await r.json()).article;
  } catch {
    return res;
  }

  let html = await res.text();
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  headers.set("netlify-cdn-cache-control", "public, durable, s-maxage=600, stale-while-revalidate=60");
  headers.set("netlify-cache-tag", "wm-content");

  if (!article) {
    headers.set("x-robots-tag", "noindex");
    return new Response(html, { status: 404, headers });
  }

  const title = `${article.seo_title || article.title} — Wesley Maraire`;
  const desc = article.seo_description || article.excerpt || "";
  const canonical = `${SITE}/news/${encodeURIComponent(article.slug)}`;
  const image = article.image ? new URL(article.image, SITE).href : `${SITE}/images/hero.jpg`;
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    article.date ? `<meta property="article:published_time" content="${esc(article.date)}">` : "",
    `<meta name="wm-meta" content="edge">`,
  ].filter(Boolean).join("\n");

  // Drop the template's own versions of these tags, then add ours.
  html = html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta\s+(name="description"|property="og:[^"]+"|name="twitter:card")[^>]*>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/i, "")
    .replace(/<\/head>/i, `${tags}\n</head>`);
  return new Response(html, { status: res.status, headers });
};

export const config = { path: "/news/*", cache: "manual", onError: "bypass" };
