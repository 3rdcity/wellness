// SEO helpers shared by the edge function (Deno) and the Node functions.
// Plain JavaScript with no imports, so it runs in both runtimes.

export const PAGE_KEYS = ["home", "about", "recipes", "contact", "directory"];

export const DEFAULT_SEO = {
  site_name: "Wellness Without Limits",
  title_format: "{site} — {title}",
  default_description: "Wellness Without Limits nurtures whole-person wellness: mind, body and soul. Because healing belongs to everyone.",
  default_image: "/images/wwl-337.jpg",
  site_url: "",
  twitter_handle: "",
  google_verification: "",
  bing_verification: "",
  discourage_indexing: false,
  pages: {
    home: { title: "Because healing belongs to everyone", description: "", image: "", noindex: false },
    about: { title: "About", description: "A movement grounded in compassion, honesty and accessibility. Wellness for every person, at every stage.", image: "/images/wwl-conversation.jpg", noindex: false },
    recipes: { title: "Recipes", description: "Nutrition basics and affordable ideas for everyday fuel. No fads, no shame, just food that works for real life.", image: "/images/recipe-beef-salad.jpg", noindex: false },
    contact: { title: "Contact", description: "Questions, partnerships or a story you want to share. We'd love to hear from you.", image: "", noindex: false },
    directory: { title: "Directory", description: "Find people, groups and services in the Wellness Without Limits community.", image: "/images/wwl-405.jpg", noindex: true },
  },
};

// Which settings page a URL path belongs to (null = recipe/post/other).
export function pageKeyForPath(pathname) {
  const p = String(pathname || "/").replace(/\/index\.html$/, "/").replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (p === "/") return "home";
  const m = p.match(/^\/(about|recipes|contact|directory)$/);
  return m ? m[1] : null;
}

export function mergeSeo(stored) {
  const s = stored && typeof stored === "object" ? stored : {};
  const pages = {};
  for (const k of PAGE_KEYS) pages[k] = { ...DEFAULT_SEO.pages[k], ...((s.pages || {})[k] || {}) };
  return { ...DEFAULT_SEO, ...s, pages };
}

export function siteOrigin(seo, requestUrl) {
  const configured = String(seo.site_url || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^\s/]+$/.test(configured)) return configured;
  return new URL(requestUrl).origin;
}

export function formatTitle(seo, title) {
  if (!title) return seo.site_name;
  if (title === seo.site_name) return title;
  return String(seo.title_format || "{site} — {title}").replace("{site}", seo.site_name).replace("{title}", title);
}

const absolute = (origin, u) => {
  if (!u) return "";
  if (/^https?:\/\//.test(u)) return u;
  return origin + (u.startsWith("/") ? u : "/" + u);
};

export function plainText(markdown, max = 160) {
  const t = String(markdown || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^[#>\-*+\s]+|[*_`~]/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return clip(t, max);
}

export function clip(text, max = 160) {
  const t = String(text || "").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : cut.length).replace(/[,;:.\s]+$/, "") + "…";
}

// "25 min", "1 hr 10 min", "1 hour" -> ISO 8601 duration. Anything else -> "".
export function isoDuration(text) {
  const t = String(text || "").toLowerCase().trim();
  const m = t.match(/^(?:(\d+)\s*(?:h|hr|hrs|hour|hours))?\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes))?$/);
  if (!m || (!m[1] && !m[2])) return "";
  return "PT" + (m[1] ? m[1] + "H" : "") + (m[2] ? m[2] + "M" : "");
}

// Work out every tag for one page.
//   kind: "page" | "recipe" | "post"
//   item: the recipe/post (null if not found)
export function buildMeta({ kind, pageKey, item, seo: rawSeo, requestUrl }) {
  const seo = mergeSeo(rawSeo);
  const origin = siteOrigin(seo, requestUrl);
  const url = new URL(requestUrl);
  let path = url.pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -10);
  const canonical = origin + path;
  const logo = origin + "/images/logo.png";
  const meta = {
    title: seo.site_name,
    description: seo.default_description,
    image: absolute(origin, seo.default_image),
    imageAlt: "",
    canonical,
    type: "website",
    noindex: Boolean(seo.discourage_indexing),
    notFound: false,
    siteName: seo.site_name,
    twitter: String(seo.twitter_handle || "").replace(/^@?/, seo.twitter_handle ? "@" : ""),
    google: seo.google_verification,
    bing: seo.bing_verification,
    jsonld: [],
  };
  const org = { "@type": "Organization", name: seo.site_name, url: origin + "/", logo };

  if (kind === "page") {
    const pg = seo.pages[pageKey] || {};
    meta.title = pageKey === "home" ? formatTitle(seo, pg.title || "") : formatTitle(seo, pg.title || pageKey);
    meta.description = pg.description || seo.default_description;
    if (pg.image) meta.image = absolute(origin, pg.image);
    if (pg.noindex) meta.noindex = true;
    if (pageKey === "home") {
      meta.canonical = origin + "/";
      meta.jsonld.push({ "@context": "https://schema.org", "@type": "WebSite", name: seo.site_name, url: origin + "/" });
      meta.jsonld.push({ "@context": "https://schema.org", ...org, description: meta.description });
    }
    return meta;
  }

  if (!item) {
    meta.title = formatTitle(seo, kind === "recipe" ? "Recipe not found" : "Article not found");
    meta.noindex = true;
    meta.notFound = true;
    return meta;
  }

  const name = item.title;
  meta.title = item.seo_title ? item.seo_title : formatTitle(seo, name);
  const image = item.seo_image || item.image;
  if (image) {
    meta.image = absolute(origin, image);
    meta.imageAlt = item.seo_image ? "" : item.image_alt || "";
  }
  if (item.noindex) meta.noindex = true;
  const crumbs = (label, listUrl) => ({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: seo.site_name, item: origin + "/" },
      { "@type": "ListItem", position: 2, name: label, item: listUrl },
      { "@type": "ListItem", position: 3, name, item: canonical },
    ],
  });

  if (kind === "recipe") {
    meta.description = clip(item.seo_description || item.intro || seo.default_description, 300);
    const recipe = {
      "@context": "https://schema.org",
      "@type": "Recipe",
      name,
      description: item.intro || meta.description,
      recipeCategory: item.category,
      recipeIngredient: item.ingredients || [],
      recipeInstructions: (item.method || []).map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
      author: org,
      url: canonical,
    };
    if (image) recipe.image = [absolute(origin, image)];
    if (item.yield) recipe.recipeYield = item.yield;
    const dur = isoDuration(item.time);
    if (dur) recipe.totalTime = dur;
    if (item.created_at) recipe.datePublished = item.created_at.slice(0, 10);
    meta.jsonld.push(recipe, crumbs("Recipes", origin + "/recipes.html"));
    return meta;
  }

  // post
  meta.type = "article";
  meta.description = clip(item.seo_description || item.excerpt || plainText(item.body, 300) || seo.default_description, 300);
  const article = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: clip(name, 110),
    description: meta.description,
    author: item.author && item.author !== seo.site_name && !/team$/i.test(item.author) ? { "@type": "Person", name: item.author } : org,
    publisher: org,
    mainEntityOfPage: canonical,
  };
  if (image) article.image = [absolute(origin, image)];
  if (item.date) article.datePublished = item.date;
  if (item.updated_at) article.dateModified = item.updated_at;
  meta.articleDate = item.date || "";
  meta.articleTag = item.tag || "";
  meta.jsonld.push(article, crumbs("Conversations", origin + "/"));
  return meta;
}

const attr = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const text = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const jsonForScript = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

// Swap the page's <title>/description for the computed ones and add the rest.
export function injectMeta(html, m) {
  const tags = [
    `<meta name="description" content="${attr(m.description)}">`,
    `<link rel="canonical" href="${attr(m.canonical)}">`,
    m.noindex ? `<meta name="robots" content="noindex, follow">` : `<meta name="robots" content="index, follow, max-image-preview:large">`,
    `<meta property="og:site_name" content="${attr(m.siteName)}">`,
    `<meta property="og:type" content="${attr(m.type)}">`,
    `<meta property="og:title" content="${attr(m.title)}">`,
    `<meta property="og:description" content="${attr(m.description)}">`,
    `<meta property="og:url" content="${attr(m.canonical)}">`,
    `<meta property="og:locale" content="en_GB">`,
    m.image ? `<meta property="og:image" content="${attr(m.image)}">` : "",
    m.image && m.imageAlt ? `<meta property="og:image:alt" content="${attr(m.imageAlt)}">` : "",
    m.articleDate ? `<meta property="article:published_time" content="${attr(m.articleDate)}">` : "",
    m.articleTag ? `<meta property="article:section" content="${attr(m.articleTag)}">` : "",
    `<meta name="twitter:card" content="${m.image ? "summary_large_image" : "summary"}">`,
    m.twitter ? `<meta name="twitter:site" content="${attr(m.twitter)}">` : "",
    `<meta name="twitter:title" content="${attr(m.title)}">`,
    `<meta name="twitter:description" content="${attr(m.description)}">`,
    m.image ? `<meta name="twitter:image" content="${attr(m.image)}">` : "",
    m.google ? `<meta name="google-site-verification" content="${attr(m.google)}">` : "",
    m.bing ? `<meta name="msvalidate.01" content="${attr(m.bing)}">` : "",
    ...m.jsonld.map((o) => `<script type="application/ld+json">${jsonForScript(o)}</script>`),
  ].filter(Boolean);

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${text(m.title)}</title>`);
  out = out.replace(/<meta\s+name="description"[^>]*>\s*/i, "");
  return out.replace(/<\/head>/i, `<!-- seo -->\n${tags.join("\n")}\n</head>`);
}

export function sitemapXml({ seo: rawSeo, posts, recipes, requestUrl }) {
  const seo = mergeSeo(rawSeo);
  const origin = siteOrigin(seo, requestUrl);
  const paths = { home: "/", about: "/about.html", recipes: "/recipes.html", contact: "/contact.html", directory: "/directory.html" };
  const urls = [];
  if (!seo.discourage_indexing) {
    for (const k of PAGE_KEYS) if (!seo.pages[k].noindex) urls.push({ loc: origin + paths[k] });
    for (const r of recipes) if (r.status === "published" && !r.noindex) urls.push({ loc: `${origin}/recipes/${encodeURIComponent(r.slug)}`, lastmod: r.updated_at || r.created_at });
    for (const p of posts) if (p.status === "published" && !p.noindex) urls.push({ loc: `${origin}/posts/${encodeURIComponent(p.slug)}`, lastmod: p.updated_at || p.date || p.created_at });
  }
  const body = urls
    .map((u) => `  <url><loc>${text(u.loc)}</loc>${u.lastmod ? `<lastmod>${text(String(u.lastmod).slice(0, 10))}</lastmod>` : ""}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function robotsTxt({ seo: rawSeo, requestUrl }) {
  const seo = mergeSeo(rawSeo);
  const origin = siteOrigin(seo, requestUrl);
  if (seo.discourage_indexing) return "User-agent: *\nDisallow: /\n";
  return `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
}
