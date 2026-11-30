// GET /media/<key> — serves images uploaded through the admin.
import { mediaStore } from "../lib/core.mjs";

export default async (req) => {
  const key = decodeURIComponent(new URL(req.url).pathname.replace(/^\/media\//, ""));
  if (!/^[A-Za-z0-9._\/-]+$/.test(key) || key.includes("..")) return new Response("Not found", { status: 404 });
  const result = await mediaStore().getWithMetadata(key, { type: "arrayBuffer" });
  if (!result) return new Response("Not found", { status: 404 });
  return new Response(result.data, {
    headers: {
      "Content-Type": result.metadata?.contentType || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
};

export const config = { path: "/media/*" };
