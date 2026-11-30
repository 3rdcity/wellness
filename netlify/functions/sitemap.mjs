// GET /sitemap.xml and /robots.txt, built from the live content and SEO settings.
import { readDoc } from "../lib/core.mjs";
import { sitemapXml, robotsTxt } from "../lib/seo.js";

const CACHE = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": "public, durable, s-maxage=3600, stale-while-revalidate=600",
  "Netlify-Cache-Tag": "wwl-content",
};

export default async (req) => {
  const seo = await readDoc("seo");
  if (new URL(req.url).pathname === "/robots.txt") {
    return new Response(robotsTxt({ seo, requestUrl: req.url }), { headers: { "Content-Type": "text/plain; charset=utf-8", ...CACHE } });
  }
  const [posts, recipes] = await Promise.all([readDoc("posts"), readDoc("recipes")]);
  return new Response(sitemapXml({ seo, posts, recipes, requestUrl: req.url }), {
    headers: { "Content-Type": "application/xml; charset=utf-8", ...CACHE },
  });
};

export const config = { path: ["/sitemap.xml", "/robots.txt"] };
