import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMeta, injectMeta, sitemapXml, robotsTxt, isoDuration, pageKeyForPath, mergeSeo, clip } from "../netlify/lib/seo.js";
import { cleanSeo } from "../netlify/lib/schema.mjs";

const URL_ = "https://wwl.netlify.app";
const recipe = {
  slug: "overnight-oats", title: "Overnight Oats", category: "Breakfast", image: "/images/x.jpg", image_alt: "Oats in a jar",
  time: "10 min", yield: "Serves 2", intro: "Breakfast is waiting.", ingredients: ["Oats", "Milk"], method: ["Mix", "Chill"],
  created_at: "2026-11-30T10:00:00Z",
};

test("page keys map from paths", () => {
  assert.equal(pageKeyForPath("/"), "home");
  assert.equal(pageKeyForPath("/index.html"), "home");
  assert.equal(pageKeyForPath("/about.html"), "about");
  assert.equal(pageKeyForPath("/recipes"), "recipes");
  assert.equal(pageKeyForPath("/recipes/oats"), null);
});

test("durations", () => {
  assert.equal(isoDuration("25 min"), "PT25M");
  assert.equal(isoDuration("1 hr 10 min"), "PT1H10M");
  assert.equal(isoDuration("5 min + overnight"), "");
});

test("recipe meta uses item fields and adds Recipe JSON-LD", () => {
  const m = buildMeta({ kind: "recipe", item: recipe, seo: {}, requestUrl: URL_ + "/recipes/overnight-oats" });
  assert.equal(m.title, "Wellness Without Limits — Overnight Oats");
  assert.equal(m.description, "Breakfast is waiting.");
  assert.equal(m.image, URL_ + "/images/x.jpg");
  assert.equal(m.canonical, URL_ + "/recipes/overnight-oats");
  const r = m.jsonld.find((x) => x["@type"] === "Recipe");
  assert.equal(r.totalTime, "PT10M");
  assert.equal(r.recipeInstructions.length, 2);
});

test("custom SEO fields win, site address is used for canonical", () => {
  const m = buildMeta({ kind: "recipe", item: { ...recipe, seo_title: "Easy oats", seo_description: "Custom", seo_image: "/media/a.jpg", noindex: true },
    seo: { site_url: "https://example.org" }, requestUrl: URL_ + "/recipes/overnight-oats" });
  assert.equal(m.title, "Easy oats");
  assert.equal(m.description, "Custom");
  assert.equal(m.image, "https://example.org/media/a.jpg");
  assert.equal(m.canonical, "https://example.org/recipes/overnight-oats");
  assert.equal(m.noindex, true);
});

test("missing items are 404 + noindex", () => {
  const m = buildMeta({ kind: "post", item: null, seo: {}, requestUrl: URL_ + "/posts/nope" });
  assert.equal(m.notFound, true);
  assert.equal(m.noindex, true);
});

test("post description falls back to body text", () => {
  const m = buildMeta({ kind: "post", item: { slug: "a", title: "A", body: "## Hi\n\nSome **bold** words and a [link](https://x.y).", tag: "Mind", author: "WWL Team" }, seo: {}, requestUrl: URL_ + "/posts/a" });
  assert.equal(m.description, "Hi Some bold words and a link.");
  assert.equal(m.type, "article");
});

test("injectMeta replaces title/description and escapes safely", () => {
  const html = '<html><head><title>Old</title>\n<meta name="description" content="old">\n</head><body></body></html>';
  const m = buildMeta({ kind: "recipe", item: { ...recipe, title: 'Oats </script><script>alert(1)</script> "&"' }, seo: {}, requestUrl: URL_ + "/recipes/x" });
  const out = injectMeta(html, m);
  assert.equal((out.match(/<title>/g) || []).length, 1);
  assert.equal((out.match(/name="description"/g) || []).length, 1);
  assert.ok(!out.includes("<script>alert(1)"));
  assert.ok(out.includes('property="og:title"'));
  assert.ok(out.includes("application/ld+json"));
});

test("sitemap lists published, indexable pages only", () => {
  const xml = sitemapXml({
    seo: {}, requestUrl: URL_ + "/sitemap.xml",
    posts: [{ slug: "p1", status: "published" }, { slug: "p2", status: "draft" }, { slug: "p3", status: "published", noindex: true }],
    recipes: [{ slug: "r1", status: "published", updated_at: "2026-11-30T00:00:00Z" }],
  });
  assert.ok(xml.includes("/posts/p1"));
  assert.ok(!xml.includes("/posts/p2"));
  assert.ok(!xml.includes("/posts/p3"));
  assert.ok(xml.includes("<lastmod>2026-11-30</lastmod>"));
  assert.ok(!xml.includes("/directory.html"), "directory is hidden from search by default");
  assert.ok(xml.includes(URL_ + "/about.html"));
});

test("robots.txt respects the hide-everything switch", () => {
  assert.match(robotsTxt({ seo: {}, requestUrl: URL_ }), /Sitemap: https:\/\/wwl\.netlify\.app\/sitemap\.xml/);
  assert.equal(robotsTxt({ seo: { discourage_indexing: true }, requestUrl: URL_ }), "User-agent: *\nDisallow: /\n");
});

test("cleanSeo validates settings", () => {
  const s = cleanSeo({ ...mergeSeo({}), google_verification: '<meta name="google-site-verification" content="abc123_XYZ" />', twitter_handle: "@wwl" });
  assert.equal(s.google_verification, "abc123_XYZ");
  assert.equal(s.twitter_handle, "wwl");
  assert.throws(() => cleanSeo({ ...mergeSeo({}), site_url: "javascript:alert(1)" }));
  assert.throws(() => cleanSeo({ ...mergeSeo({}), site_name: "" }));
  assert.throws(() => cleanSeo({ ...mergeSeo({}), google_verification: '"><script>' }));
});

test("clip keeps whole words", () => {
  const long = "Rest is not a reward you earn after burnout. It is part of how we stay well, and small breaks across the day add up to real recovery over a week.";
  const out = clip(long, 100);
  assert.ok(out.length <= 100);
  assert.ok(out.endsWith("…"));
  assert.ok(long.startsWith(out.slice(0, -1)) && long[out.length - 1] === " ", "cuts at a space");
});
