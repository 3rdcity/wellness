// Admin image uploads, stored in Netlify Blobs and served from /media/<key>.
//   POST   /api/upload           multipart form with a "file" field
//   GET    /api/upload           list uploaded images
//   DELETE /api/upload?key=...   remove one
import { handle, json, error, requireAdmin, mediaStore, HttpError } from "../lib/core.mjs";
import { randomBytes } from "node:crypto";

const MAX_BYTES = 4.5 * 1024 * 1024;
const TYPES = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  "image/webp": { ext: "webp", magic: (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP" },
  "image/gif": { ext: "gif", magic: (b) => String.fromCharCode(...b.slice(0, 3)) === "GIF" },
};

export default handle(async (req) => {
  requireAdmin(req);
  const store = mediaStore();

  if (req.method === "GET") {
    const { blobs } = await store.list();
    const items = await Promise.all(
      blobs.map(async (b) => {
        const meta = await store.getMetadata(b.key);
        return { key: b.key, url: `/media/${b.key}`, ...(meta?.metadata || {}) };
      }),
    );
    items.sort((a, b) => ((a.uploaded_at || "") < (b.uploaded_at || "") ? 1 : -1));
    return json({ items });
  }

  if (req.method === "DELETE") {
    const key = new URL(req.url).searchParams.get("key") || "";
    if (!/^[A-Za-z0-9._\/-]+$/.test(key) || key.includes("..")) return error(400, "Bad key.");
    await store.delete(key);
    return json({ ok: true });
  }

  if (req.method !== "POST") return error(405, "Method not allowed.");

  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES + 64 * 1024) {
    throw new HttpError(413, "That image is too big. Try one under 4MB.");
  }
  const form = await req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") return error(400, "No file received.");
  const kind = TYPES[file.type];
  if (!kind) return error(415, "Please upload a JPG, PNG, WebP or GIF image.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) throw new HttpError(413, "That image is too big. Try one under 4MB.");
  if (!kind.magic(bytes)) return error(415, "That file doesn't look like the image type it claims to be.");

  const month = new Date().toISOString().slice(0, 7);
  const base = String(file.name || "image").replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";
  const key = `${month}/${base}-${randomBytes(4).toString("hex")}.${kind.ext}`;
  await store.set(key, bytes, {
    metadata: { contentType: file.type, name: String(file.name || "").slice(0, 120), size: bytes.byteLength, uploaded_at: new Date().toISOString() },
  });
  return json({ url: `/media/${key}`, key }, 201);
});

export const config = { path: "/api/upload" };
