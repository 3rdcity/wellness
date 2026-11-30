// Admin API. Every route needs a signed-in session.
//   GET    /api/admin/summary
//   GET    /api/admin/:collection              posts | recipes | directory | nav | messages
//   POST   /api/admin/:collection              create (posts, recipes, directory)
//   PUT    /api/admin/nav                      replace the whole menu
//   GET    /api/admin/seo   PUT /api/admin/seo  site-wide SEO settings
//   POST   /api/admin/:collection/reorder      { ids: [...] }
//   PUT    /api/admin/:collection/:id          update
//   PATCH  /api/admin/messages/:id             { read?, archived? }
//   DELETE /api/admin/:collection/:id
import {
  handle, json, error, readJsonBody, requireAdmin, readDoc, writeDoc,
  messageStore, purgePublicCache, newId, COLLECTIONS, HttpError,
} from "../lib/core.mjs";
import { SCHEMAS, cleanNav, cleanSeo } from "../lib/schema.mjs";
import { mergeSeo } from "../lib/seo.js";

function uniqueSlug(items, slug, selfId) {
  const taken = new Set(items.filter((x) => x.id !== selfId).map((x) => x.slug));
  if (!slug) slug = "untitled";
  if (!taken.has(slug)) return slug;
  let n = 2;
  while (taken.has(`${slug}-${n}`)) n++;
  return `${slug}-${n}`;
}

async function listMessages() {
  const store = messageStore();
  const { blobs } = await store.list();
  const items = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return items.filter(Boolean).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

async function handleCollection(req, name, id) {
  const schema = SCHEMAS[name];
  const items = await readDoc(name);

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
      slug: uniqueSlug(items, clean.slug),
      order: items.reduce((m, x) => Math.max(m, x.order ?? 0), -1) + 1,
      created_at: now,
      updated_at: now,
    };
    if (name === "recipes" && item.featured) items.forEach((x) => (x.featured = false));
    items.push(item);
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
      slug: uniqueSlug(items, clean.slug, prev.id),
      order: prev.order ?? 0,
      created_at: prev.created_at,
      updated_at: new Date().toISOString(),
    };
    if (name === "recipes" && item.featured) items.forEach((x) => (x.featured = false));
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

async function handleMessages(req, id) {
  if (req.method === "GET" && !id) return json({ items: await listMessages() });
  if (!id || !/^[A-Za-z0-9-]+$/.test(id)) return error(404, "Not found.");
  const store = messageStore();
  const msg = await store.get(id, { type: "json" });
  if (!msg) return error(404, "That message no longer exists.");

  if (req.method === "GET") return json({ item: msg });
  if (req.method === "PATCH") {
    const body = await readJsonBody(req, 4096);
    if ("read" in body) msg.read = Boolean(body.read);
    if ("archived" in body) msg.archived = Boolean(body.archived);
    await store.setJSON(id, msg);
    return json({ item: msg });
  }
  if (req.method === "DELETE") {
    await store.delete(id);
    return json({ ok: true });
  }
  return error(405, "Method not allowed.");
}

export default handle(async (req, context) => {
  requireAdmin(req);
  const { collection, id } = context.params || {};

  if (collection === "summary" && req.method === "GET") {
    const [posts, recipes, directory, nav, messages] = await Promise.all([
      readDoc("posts"), readDoc("recipes"), readDoc("directory"), readDoc("nav"), listMessages(),
    ]);
    const count = (xs) => ({ total: xs.length, published: xs.filter((x) => x.status === "published").length });
    return json({
      posts: count(posts),
      recipes: count(recipes),
      directory: count(directory),
      nav: { total: nav.length, visible: nav.filter((x) => x.visible).length },
      messages: {
        total: messages.length,
        unread: messages.filter((m) => !m.read && !m.archived).length,
        recent: messages.filter((m) => !m.archived).slice(0, 5),
      },
    });
  }

  if (collection === "nav") {
    if (id) return error(404, "Not found.");
    if (req.method === "GET") return json({ items: await readDoc("nav") });
    if (req.method === "PUT") {
      const { items } = await readJsonBody(req);
      const clean = cleanNav(items);
      await writeDoc("nav", clean);
      await purgePublicCache();
      return json({ items: clean });
    }
    return error(405, "Method not allowed.");
  }

  if (collection === "seo") {
    if (id) return error(404, "Not found.");
    if (req.method === "GET") return json({ settings: mergeSeo(await readDoc("seo")) });
    if (req.method === "PUT") {
      const clean = cleanSeo(await readJsonBody(req));
      await writeDoc("seo", clean);
      await purgePublicCache();
      return json({ settings: mergeSeo(clean) });
    }
    return error(405, "Method not allowed.");
  }

  if (collection === "messages") return handleMessages(req, id);
  if (COLLECTIONS.includes(collection)) return handleCollection(req, collection, id);
  return error(404, "Not found.");
});

export const config = { path: ["/api/admin/:collection", "/api/admin/:collection/:id"] };
