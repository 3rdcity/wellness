// Field rules for publications and news articles. Everything coming from the
// admin passes through clean() before it is stored, so the public pages can
// trust the shape.
import { HttpError } from "./core.mjs";

export const STATUSES = ["published", "draft"];
export const KINDS = ["publication", "talk", "teaching"];
// Suggested labels per kind. The admin offers these, but any short label is allowed.
export const WORK_TYPES = {
  publication: ["Journal article", "Book", "Book chapter", "Policy brief", "Report", "Working paper", "Op-ed", "Blog post"],
  talk: ["Talk", "Keynote", "Panel", "Workshop", "Podcast", "Interview"],
  teaching: ["Course", "Seminar", "Guest lecture", "Supervision"],
};
export const ARTICLE_CATEGORIES = ["Announcement", "Media", "Event"];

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

const year = (v, field = "Year") => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1900 || n > 2100) throw new HttpError(400, `${field} must be a year like 2025.`);
  return n;
};

// DOI like 10.1017/S0021855324000251. Pasted doi.org links are trimmed down.
export function cleanDoi(v) {
  let s = str(v, 200, "DOI").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
  if (s && !/^10\.\d{4,9}\/\S+$/.test(s)) throw new HttpError(400, "DOI should look like 10.1017/S0021855324000251.");
  return s;
}

export const SCHEMAS = {
  publications: {
    prefix: "pub",
    clean(input) {
      const title = required(str(input.title, 300, "Title"), "Title");
      const kind = oneOf(input.kind, KINDS, "Kind", "publication");
      return {
        kind,
        type: str(input.type, 40, "Type") || WORK_TYPES[kind][0],
        title,
        authors: str(input.authors, 500, "Authors"),
        venue: str(input.venue, 200, kind === "publication" ? "Journal or publisher" : "Host"),
        details: str(input.details, 200, "Details"),
        year: year(input.year),
        when: str(input.when, 60, "Date label"),
        city: str(input.city, 80, "City"),
        summary: str(input.summary, 2000, "Summary"),
        url: safeHref(input.url, "Main link"),
        pdf_url: safeHref(input.pdf_url, "PDF link"),
        doi: cleanDoi(input.doi),
        image: image(input.image, "Image"),
        image_alt: str(input.image_alt, 300, "Alt text"),
        home: bool(input.home),
        status: oneOf(input.status, STATUSES, "Status", "draft"),
        order: num(input.order),
      };
    },
  },
  articles: {
    prefix: "art",
    clean(input) {
      const title = required(str(input.title, 200, "Title"), "Title");
      return {
        title,
        slug: slugify(input.slug || title),
        category: oneOf(input.category, ARTICLE_CATEGORIES, "Category", "Announcement"),
        date: date(input.date, "Date"),
        source: str(input.source, 160, "Source"),
        excerpt: str(input.excerpt, 600, "Summary"),
        image: image(input.image, "Lead image"),
        image_alt: str(input.image_alt, 300, "Alt text"),
        caption: str(input.caption, 300, "Caption"),
        body: str(input.body, 100000, "Body"),
        tags: list(input.tags, 12, 40, "Tags"),
        external_url: safeHref(input.external_url, "External link"),
        featured: bool(input.featured),
        seo_title: str(input.seo_title, 120, "Search title"),
        seo_description: str(input.seo_description, 320, "Search description"),
        status: oneOf(input.status, STATUSES, "Status", "draft"),
        order: num(input.order),
      };
    },
  },
};
