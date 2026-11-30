// /api/auth/session (GET), /api/auth/login (POST), /api/auth/logout (POST)
import {
  handle, json, error, readJsonBody, isAdmin, adminConfigured, passwordMatches,
  createSessionCookie, clearSessionCookie, rateLimit, resetRateLimit, clientIp,
} from "../lib/core.mjs";

export default handle(async (req, context) => {
  const action = context.params?.action;

  if (action === "session" && req.method === "GET") {
    return json({ admin: isAdmin(req), configured: adminConfigured() });
  }

  if (action === "login" && req.method === "POST") {
    if (!adminConfigured()) {
      return error(503, "The admin password hasn't been set yet. Add ADMIN_PASSWORD in Netlify's environment variables, then redeploy.");
    }
    const ip = clientIp(req, context);
    await rateLimit("login", ip, 8, 15 * 60);
    const { password } = await readJsonBody(req, 4096);
    if (!passwordMatches(password)) {
      await new Promise((r) => setTimeout(r, 400));
      return error(401, "That password didn't work.");
    }
    await resetRateLimit("login", ip);
    return json({ admin: true }, 200, { "Set-Cookie": createSessionCookie(req) });
  }

  if (action === "logout" && req.method === "POST") {
    return json({ admin: false }, 200, { "Set-Cookie": clearSessionCookie(req) });
  }

  return error(404, "Not found.");
});

export const config = { path: "/api/auth/:action" };
