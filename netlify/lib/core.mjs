// Shared helpers for the WWL Netlify Functions: storage, sessions, responses.
import { getStore } from "@netlify/blobs";
import { createHmac, createHash, timingSafeEqual, randomBytes } from "node:crypto";

import seedPosts from "../../public/content/posts.json" with { type: "json" };
import seedRecipes from "../../public/content/recipes.json" with { type: "json" };
import seedDirectory from "../../public/content/directory.json" with { type: "json" };
import seedNav from "../../public/content/nav.json" with { type: "json" };
import { DEFAULT_SEO } from "./seo.js";

export const SEEDS = {
  posts: seedPosts,
  recipes: seedRecipes,
  directory: seedDirectory,
  nav: seedNav,
  seo: DEFAULT_SEO,
};

export const COLLECTIONS = ["posts", "recipes", "directory"];

const SESSION_COOKIE = "wwl_session";
const SESSION_HOURS = 12;

// ---------- stores ----------

export const contentStore = () => getStore({ name: "content", consistency: "strong" });
export const messageStore = () => getStore({ name: "messages", consistency: "strong" });
export const mediaStore = () => getStore({ name: "media", consistency: "strong" });
export const limitStore = () => getStore({ name: "ratelimits", consistency: "strong" });

// Collections live as one JSON document each. The first read seeds them from
// the bundled content/*.json so the live site starts with today's content.
export async function readDoc(name) {
  const store = contentStore();
  const data = await store.get(name, { type: "json" });
  if (data !== null && data !== undefined) return data;
  const seed = structuredClone(SEEDS[name] ?? []);  // arrays, except "seo" (an object)
  await store.setJSON(name, seed);
  return seed;
}

export async function writeDoc(name, value) {
  await contentStore().setJSON(name, value);
}

// ---------- responses ----------

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

export const error = (status, message, extra = {}) => json({ error: message, ...extra }, status);

export async function readJsonBody(req, maxBytes = 512 * 1024) {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "That's too much data in one go.");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }
}

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function handle(fn) {
  return async (req, context) => {
    try {
      return await fn(req, context);
    } catch (err) {
      if (err instanceof HttpError) return error(err.status, err.message, err.extra);
      console.error(err);
      return error(500, "Something went wrong on our side.");
    }
  };
}

// ---------- auth ----------

function sessionSecret() {
  const explicit = process.env.SESSION_SECRET;
  if (explicit && explicit.length >= 16) return explicit;
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return null;
  // Derived from the password, so changing the password signs everyone out.
  return createHash("sha256").update("wwl-session:" + pw).digest("hex");
}

const b64url = (buf) => Buffer.from(buf).toString("base64url");

function sign(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function passwordMatches(candidate) {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || typeof candidate !== "string") return false;
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(pw).digest();
  return timingSafeEqual(a, b);
}

export function adminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD);
}

export function createSessionCookie(req) {
  const secret = sessionSecret();
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(JSON.stringify({ iat: now, exp: now + SESSION_HOURS * 3600, n: b64url(randomBytes(8)) }));
  const token = `${payload}.${sign(payload, secret)}`;
  return cookieHeader(req, token, SESSION_HOURS * 3600);
}

export function clearSessionCookie(req) {
  return cookieHeader(req, "", 0);
}

function cookieHeader(req, value, maxAge) {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function readCookie(req, name) {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

export function isAdmin(req) {
  const secret = sessionSecret();
  if (!secret) return false;
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  const expected = sign(payload, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof data.exp === "number" && data.exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

// Every admin call needs a valid session. Writes also need a custom header,
// which browsers won't send cross-site without a CORS preflight (CSRF guard).
export function requireAdmin(req) {
  if (!isAdmin(req)) throw new HttpError(401, "Please sign in again.");
  if (req.method !== "GET" && req.method !== "HEAD" && req.headers.get("x-wwl-admin") !== "1") {
    throw new HttpError(403, "Missing admin request header.");
  }
}

// ---------- rate limiting ----------

export function clientIp(req, context) {
  return context?.ip || req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

// Fixed-window counter in Blobs. Good enough to slow down guessing and spam.
export async function rateLimit(bucket, key, limit, windowSeconds) {
  const store = limitStore();
  const id = `${bucket}/${createHash("sha256").update(key).digest("hex").slice(0, 32)}`;
  const now = Date.now();
  const entry = (await store.get(id, { type: "json" })) || { count: 0, start: now };
  if (now - entry.start > windowSeconds * 1000) {
    entry.count = 0;
    entry.start = now;
  }
  entry.count += 1;
  await store.setJSON(id, entry);
  if (entry.count > limit) {
    const retry = Math.ceil((entry.start + windowSeconds * 1000 - now) / 1000);
    throw new HttpError(429, "Too many attempts. Please wait a few minutes and try again.", { retry_after: retry });
  }
}

export async function resetRateLimit(bucket, key) {
  const id = `${bucket}/${createHash("sha256").update(key).digest("hex").slice(0, 32)}`;
  await limitStore().delete(id);
}

// ---------- cache purge ----------

export async function purgePublicCache() {
  try {
    const { purgeCache } = await import("@netlify/functions");
    await purgeCache({ tags: ["wwl-content"] });
  } catch (err) {
    // Not available in local dev. Public responses have a short TTL anyway.
    if (process.env.NETLIFY_DEV !== "true") console.warn("Cache purge failed:", err?.message);
  }
}

export const newId = (prefix) => `${prefix}-${randomBytes(6).toString("hex")}`;
