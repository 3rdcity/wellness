// Admin API. Every route needs a signed-in session.
//   GET    /api/admin/summary
//   GET    /api/admin/:collection              publications | articles
//   POST   /api/admin/:collection              create
//   POST   /api/admin/:collection/reorder      { ids: [...] }
//   PUT    /api/admin/:collection/:id          update
//   DELETE /api/admin/:collection/:id
//   GET    /api/admin/doi?doi=10.xxxx/yyyy     look up a DOI on Crossref to prefill a publication
import {
  handle, json, error, readJsonBody, requireAdmin, readDoc, writeDoc,
  purgePublicCache, newId, COLLECTIONS, HttpError,
} from "../lib/core.mjs";
import { SCHEMAS, cleanDoi } from "../lib/schema.mjs";

function uniqueSlug(items, slug, selfId) {
  const taken = new Set(items.filter((x) => x.id !== selfId).map((x) => x.slug));
  if (!slug) slug = "untitled";
  if (!taken.has(slug)) return slug;
  let n = 2;
  while (taken.has(`${slug}-${n}`)) n++;
  return `${slug}-${n}`;
}

// Only one article can be the featured story on the News page.
function applyFeatured(name, items, item) {
  if (name === "articles" && item.featured) items.forEach((x) => { if (x.id !== item.id) x.featured = false; });
}

async function handleCollection(req, name, id) {
  const schema = SCHEMAS[name];
  const items = await readDoc(name);
  const withSlug = name === "articles";

  if (req.method === "GET" && !id) return json({ items });

  if (req.method === "POST" && id === "reorder") {
    const { ids } = await readJsonBody(req);
    if (!Array.isArray(ids)) throw new HttpError(400, "ids must be a list.");
    const pos = new Map(ids.map((x, i) => [x, i]));
    for (const item of items) if (pos.has(item.id)) item.order = pos.get(item.id);
    items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    await writeDoc(name, items);
    await purgePublicCache();
    return json({ items });
  }

  if (req.method === "POST" && !id) {
    const clean = schema.clean(await readJsonBody(req));
    const now = new Date().toISOString();
    const item = {
      id: newId(schema.prefix),
      ...clean,
      order: items.reduce((m, x) => Math.min(m, x.order ?? 0), 1) - 1, // new items go to the top
      created_at: now,
      updated_at: now,
    };
    if (withSlug) item.slug = uniqueSlug(items, clean.slug);
    applyFeatured(name, items, item);
    items.unshift(item);
    await writeDoc(name, items);
    await purgePublicCache();
    return json({ item }, 201);
  }

  const index = items.findIndex((x) => x.id === id);
  if (index === -1) return error(404, "That item no longer exists. It may have been deleted.");

  if (req.method === "GET") return json({ item: items[index] });

  if (req.method === "PUT") {
    const clean = schema.clean(await readJsonBody(req));
    const prev = items[index];
    const item = {
      ...prev,
      ...clean,
      id: prev.id,
      order: prev.order ?? 0,
      created_at: prev.created_at,
      updated_at: new Date().toISOString(),
    };
    if (withSlug) item.slug = uniqueSlug(items, clean.slug, prev.id);
    applyFeatured(name, items, item);
    items[index] = item;
    await writeDoc(name, items);
    await purgePublicCache();
    return json({ item });
  }

  if (req.method === "DELETE") {
    items.splice(index, 1);
    await writeDoc(name, items);
    await purgePublicCache();
    return json({ ok: true });
  }

  return error(405, "Method not allowed.");
}

// Crossref metadata -> publication fields. Best effort: fields it can't find stay empty.
async function lookupDoi(req) {
  const doi = cleanDoi(new URL(req.url).searchParams.get("doi"));
  if (!doi) throw new HttpError(400, "Paste a DOI first.");
  let res;
  try {
    res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: { accept: "application/json", "user-agent": "personal-site-admin/1.0" },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new HttpError(502, "Couldn't reach Crossref. Try again, or fill the fields in by hand.");
  }
  if (res.status === 404) throw new HttpError(404, "Crossref doesn't know that DOI. Check it, or fill the fields in by hand.");
  if (!res.ok) throw new HttpError(502, "Crossref didn't answer properly. Fill the fields in by hand.");
  const m = (await res.json()).message || {};
  const first = (v) => (Array.isArray(v) ? v[0] : v) || "";
  const parts = (m.issued || m.published || m["published-print"] || m["published-online"] || {})["date-parts"];
  const typeMap = { "journal-article": "Journal article", "book-chapter": "Book chapter", book: "Book", monograph: "Book", report: "Report", "posted-content": "Working paper" };
  const details = [m.volume && `vol. ${m.volume}`, m.issue && `no. ${m.issue}`, m.page && `pp. ${m.page}`].filter(Boolean).join(", ");
  return json({
    fields: {
      title: first(m.title).replace(/\s+/g, " ").trim(),
      authors: (m.author || []).map((a) => [a.given, a.family].filter(Boolean).join(" ") || a.name).filter(Boolean).join(", "),
      venue: first(m["container-title"]) || m.publisher || "",
      details: details || (first(m["container-title"]) ? m.publisher || "" : ""),
      year: parts?.[0]?.[0] || "",
      type: typeMap[m.type] || "",
      url: `https://doi.org/${doi}`,
      doi,
    },
  });
}

export default handle(async (req, context) => {
  requireAdmin(req);
  const { collection, id } = context.params || {};

  if (collection === "summary" && req.method === "GET") {
    const [publications, articles] = await Promise.all([readDoc("publications"), readDoc("articles")]);
    const count = (xs) => ({ total: xs.length, published: xs.filter((x) => x.status === "published").length });
    const byKind = (k) => count(publications.filter((x) => x.kind === k));
    const recent = [...publications.map((x) => ({ ...x, collection: "publications" })), ...articles.map((x) => ({ ...x, collection: "articles" }))]
      .sort((a, b) => ((a.updated_at || a.created_at || "") < (b.updated_at || b.created_at || "") ? 1 : -1))
      .slice(0, 6)
      .map(({ id, title, status, collection, kind, updated_at }) => ({ id, title, status, collection, kind, updated_at }));
    return json({
      publications: byKind("publication"),
      talks: byKind("talk"),
      teaching: byKind("teaching"),
      articles: count(articles),
      recent,
    });
  }

  if (collection === "doi" && req.method === "GET" && !id) return lookupDoi(req);
  if (COLLECTIONS.includes(collection)) return handleCollection(req, collection, id);
  return error(404, "Not found.");
});

export const config = { path: ["/api/admin/:collection", "/api/admin/:collection/:id"] };
