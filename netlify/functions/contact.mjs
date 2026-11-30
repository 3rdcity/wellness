// POST /api/contact — the public contact form. Accepts JSON or form data.
import { handle, json, error, messageStore, rateLimit, clientIp, HttpError } from "../lib/core.mjs";
import { cleanMessage } from "../lib/schema.mjs";
import { randomBytes } from "node:crypto";

export default handle(async (req, context) => {
  if (req.method !== "POST") return error(405, "Method not allowed.");
  if (Number(req.headers.get("content-length") || 0) > 64 * 1024) throw new HttpError(413, "That message is too long.");

  let input;
  const type = req.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    input = await req.json().catch(() => ({}));
  } else {
    const form = await req.formData();
    input = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  }

  // Honeypot: real people never see or fill this field.
  if (input.company) return json({ ok: true });

  const clean = cleanMessage(input);
  await rateLimit("contact", clientIp(req, context), 5, 10 * 60);

  const now = new Date();
  const id = `${now.toISOString().replace(/[-:.TZ]/g, "")}-${randomBytes(4).toString("hex")}`;
  await messageStore().setJSON(id, {
    id,
    ...clean,
    created_at: now.toISOString(),
    read: false,
    archived: false,
  });
  return json({ ok: true }, 201);
});

export const config = { path: "/api/contact" };
