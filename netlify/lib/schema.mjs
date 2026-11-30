// Field rules for each content type. Everything coming from the admin passes
// through clean() before it is stored, so the public pages can trust the shape.
import { HttpError } from "./core.mjs";
import { PAGE_KEYS } from "./seo.js";

export const POST_TAGS = ["Health", "Movement", "Mind", "Nutrition"];
export const RECIPE_CATEGORIES = ["Breakfast", "Mains", "Snacks", "Drinks"];
export const RECIPE_TONES = ["", "light", "teal", "dark"];
export const STATUSES = ["published", "draft"];
export const MESSAGE_TOPICS = [
  "Joining the community",
  "Partnerships & workplace wellness",
  "Expert voices",
  "Sharing my story",
  "Something else",
];

export function slugify(text) {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const str = (v, max, field) => {
  if (v === null || v === undefined) return "";
  if (typeof v !== "string" && typeof v !== "number") throw new HttpError(400, `${field} must be text.`);
  const s = String(v).replace(/\r\n/g, "\n").trim();
  if (s.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters).`);
  return s;
};

const required = (v, field) => {
  if (!v) throw new HttpError(400, `${field} is required.`);
  return v;
};

const oneOf = (v, list, field, fallback) => {
  if (v === undefined || v === null || v === "") v = fallback;
  if (!list.includes(v)) throw new HttpError(400, `${field} must be one of: ${list.filter(Boolean).join(", ")}.`);
  return v;
};

const bool = (v) => v === true || v === "true" || v === 1 || v === "on";

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const list = (v, maxItems, maxLen, field) => {
  if (v === undefined || v === null) return [];
  if (typeof v === "string") v = v.split("\n");
  if (!Array.isArray(v)) throw new HttpError(400, `${field} must be a list.`);
  const out = v.map((x) => str(x, maxLen, field)).filter(Boolean);
  if (out.length > maxItems) throw new HttpError(400, `${field} has too many items (max ${maxItems}).`);
  return out;
};

const date = (v, field) => {
  if (!v) return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
    throw new HttpError(400, `${field} must be a date like 2026-12-01.`);
  }
  return v;
};

// Links: site-relative paths, anchors, http(s), mailto and tel only.
export function safeHref(v, field = "Link", { allowEmpty = true } = {}) {
  const s = str(v, 500, field);
  if (!s) {
    if (allowEmpty) return "";
    throw new HttpError(400, `${field} is required.`);
  }
  if (/\s/.test(s)) throw new HttpError(400, `${field} can't contain spaces.`);
  const scheme = s.match(/^([a-z][a-z0-9+.-]*):/i);
  if (scheme && !["http", "https", "mailto", "tel"].includes(scheme[1].toLowerCase())) {
    throw new HttpError(400, `${field} must start with /, https://, mailto: or tel:.`);
  }
  if (s.startsWith("//")) throw new HttpError(400, `${field} must include https://.`);
  return s;
}

// Images: bundled /images/..., uploaded /media/..., or an https URL.
const image = (v, field = "Image") => {
  const s = str(v, 500, field);
  if (!s) return "";
  if (/^\/(images|media)\/[A-Za-z0-9._\/-]+$/.test(s) || /^https:\/\/\S+$/.test(s)) return s;
  throw new HttpError(400, `${field} must be an uploaded image or an https:// link.`);
};

const email = (v, field = "Email", max = 200) => {
  const s = str(v, max, field);
  if (s && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)) throw new HttpError(400, `${field} doesn't look like an email address.`);
  return s;
};

export const SCHEMAS = {
  posts: {
    prefix: "post",
    titleField: "title",
    clean(input) {
      const title = required(str(input.title, 200, "Title"), "Title");
      return {
        title,
        slug: slugify(input.slug || title),
        tag: oneOf(input.tag, POST_TAGS, "Tag", "Health"),
        author: str(input.author, 120, "Author") || "WWL Team",
        date: date(input.date, "Date"),
        image: image(input.image, "Cover image"),
        image_alt: str(input.image_alt, 300, "Alt text"),
        excerpt: str(input.excerpt, 600, "Excerpt"),
        body: str(input.body, 100000, "Body"),
        featured: bool(input.featured),
        seo_title: str(input.seo_title, 120, "Search title"),
        seo_description: str(input.seo_description, 320, "Search description"),
        seo_image: image(input.seo_image, "Share image"),
        noindex: bool(input.noindex),
        status: oneOf(input.status, STATUSES, "Status", "draft"),
        order: num(input.order),
      };
    },
  },
  recipes: {
    prefix: "recipe",
    titleField: "title",
    clean(input) {
      const title = required(str(input.title, 200, "Title"), "Title");
      return {
        title,
        slug: slugify(input.slug || title),
        category: oneOf(input.category, RECIPE_CATEGORIES, "Category", "Mains"),
        image: image(input.image, "Photo"),
        image_alt: str(input.image_alt, 300, "Alt text"),
        tone: oneOf(input.tone ?? "", RECIPE_TONES, "Tile colour", ""),
        time: str(input.time, 60, "Time"),
        yield: str(input.yield, 60, "Yield"),
        intro: str(input.intro, 1000, "Intro"),
        ingredients: list(input.ingredients, 80, 300, "Ingredients"),
        method: list(input.method, 40, 1500, "Method"),
        tip: str(input.tip, 1000, "Tip"),
        featured: bool(input.featured),
        homepage: bool(input.homepage),
        seo_title: str(input.seo_title, 120, "Search title"),
        seo_description: str(input.seo_description, 320, "Search description"),
        seo_image: image(input.seo_image, "Share image"),
        noindex: bool(input.noindex),
        status: oneOf(input.status, STATUSES, "Status", "draft"),
        order: num(input.order),
      };
    },
  },
  directory: {
    prefix: "listing",
    titleField: "name",
    clean(input) {
      const name = required(str(input.name, 200, "Name"), "Name");
      return {
        name,
        slug: slugify(input.slug || name),
        category: str(input.category, 60, "Category") || "Other",
        summary: str(input.summary, 400, "Short description"),
        description: str(input.description, 5000, "Full description"),
        location: str(input.location, 160, "Location"),
        website: safeHref(input.website, "Website"),
        email: email(input.email),
        phone: str(input.phone, 40, "Phone"),
        image: image(input.image, "Image"),
        image_alt: str(input.image_alt, 300, "Alt text"),
        featured: bool(input.featured),
        status: oneOf(input.status, STATUSES, "Status", "draft"),
        order: num(input.order),
      };
    },
  },
};

export function cleanNav(input) {
  if (!Array.isArray(input)) throw new HttpError(400, "Navigation must be a list of links.");
  if (input.length > 20) throw new HttpError(400, "That's a lot of links. Keep the menu to 20 or fewer.");
  return input.map((item, i) => ({
    id: str(item.id, 40, "Id") || `nav-${Date.now().toString(36)}-${i}`,
    label: required(str(item.label, 40, "Label"), "Label"),
    href: safeHref(item.href, `Link for "${item.label || "item"}"`, { allowEmpty: false }),
    visible: bool(item.visible),
    new_tab: bool(item.new_tab),
  }));
}

export function cleanMessage(input) {
  return {
    name: required(str(input.name, 120, "Name"), "Your name"),
    email: required(email(input.email, "Email", 200), "Email"),
    phone: str(input.phone, 40, "Phone"),
    topic: MESSAGE_TOPICS.includes(input.topic) ? input.topic : "Something else",
    message: required(str(input.message, 5000, "Message"), "Message"),
  };
}

const TITLE_FORMATS = ["{site} — {title}", "{title} — {site}", "{title} | {site}"];

export function cleanSeo(input) {
  if (!input || typeof input !== "object") throw new HttpError(400, "SEO settings must be an object.");
  const siteUrl = str(input.site_url, 200, "Site address").replace(/\/+$/, "");
  if (siteUrl && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(siteUrl)) {
    throw new HttpError(400, "Site address should look like https://www.example.org (no path).");
  }
  const token = (v, field) => {
    let t = str(v, 200, field);
    // Accept the whole <meta ... content="..."> tag pasted from Google or Bing.
    const m = t.match(/content=["']([^"']+)["']/i);
    if (m) t = m[1];
    if (t && !/^[A-Za-z0-9_\-.=+\/]+$/.test(t)) throw new HttpError(400, `${field} should be just the code, letters and numbers only.`);
    return t;
  };
  const pages = {};
  for (const key of PAGE_KEYS) {
    const pg = (input.pages || {})[key] || {};
    pages[key] = {
      title: str(pg.title, 120, `${key} page title`),
      description: str(pg.description, 320, `${key} page description`),
      image: image(pg.image, `${key} page share image`),
      noindex: bool(pg.noindex),
    };
  }
  return {
    site_name: required(str(input.site_name, 80, "Site name"), "Site name"),
    title_format: TITLE_FORMATS.includes(input.title_format) ? input.title_format : TITLE_FORMATS[0],
    default_description: str(input.default_description, 320, "Default description"),
    default_image: image(input.default_image, "Default share image"),
    site_url: siteUrl,
    twitter_handle: str(input.twitter_handle, 40, "X / Twitter handle").replace(/^@/, "").replace(/[^A-Za-z0-9_]/g, ""),
    google_verification: token(input.google_verification, "Google verification code"),
    bing_verification: token(input.bing_verification, "Bing verification code"),
    discourage_indexing: bool(input.discourage_indexing),
    pages,
  };
}
