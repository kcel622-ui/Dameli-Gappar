// /api/google/<action>:  callback (редирект от Google), cron (Vercel Cron), и админ-действия с заголовком x-admin-key:
// status | connect | test | sync | disconnect
const crypto = require("crypto");
const g = require("../_google");
const { adminCheck } = require("../_guard");
const { persistent } = require("../_store");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (a, b) => { a = Buffer.from(String(a || "")); b = Buffer.from(String(b || "")); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const go = (res, loc) => { res.statusCode = 302; res.setHeader("Location", loc); res.end(); };

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const action = String((req.query || {}).action || "");
  try {
    if (action === "callback") { // Google возвращает сюда маму после согласия; подлинность проверяется подписанным state
      if (!g.configured()) return go(res, "/admin.html?error=not_configured");
      if (process.env.VERCEL && !persistent) return go(res, "/admin.html?error=no_storage");
      const r = await g.handleCallback(req, req.query || {});
      return go(res, r.ok ? "/admin.html?connected=1" : "/admin.html?error=" + encodeURIComponent(r.error));
    }
    if (action === "cron") {
      const s = process.env.CRON_SECRET;
      if (!s || !same(req.headers.authorization, "Bearer " + s)) return res.status(401).json({ ok: false });
      return res.status(200).json({ ok: true, ...(g.configured() ? await g.reconcileAll() : {}) });
    }
    const auth = await adminCheck(req, req.headers["x-admin-key"]);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    if (action === "status") {
      if (req.method !== "GET") return res.status(405).json({ ok: false });
      const configured = g.configured();
      return res.status(200).json({ ok: true, configured, weakKey: String(process.env.ADMIN_KEY || "").length < 16, storage: persistent || !process.env.VERCEL, redirectUri: g.redirectUri(req), connection: await g.connection(), stats: configured ? await g.stats() : null, external: configured ? (await g.externalEvents()).filter((e) => e.date >= new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10)).length : 0 });
    }
    if (req.method !== "POST") return res.status(405).json({ ok: false });
    if (!g.configured() && action !== "disconnect") return res.status(409).json({ ok: false, error: "not_configured" });
    if (action === "connect") return res.status(200).json({ ok: true, url: g.authUrl(req) });
    if (action === "test") { try { await g.test(); return res.status(200).json({ ok: true }); } catch (e) { return res.status(200).json({ ok: false, error: e.code === "not_connected" ? "not_connected" : e.message }); } }
    if (action === "sync") return res.status(200).json({ ok: true, ...(await g.reconcileAll()) });
    if (action === "disconnect") { await g.disconnect(); return res.status(200).json({ ok: true }); }
    return res.status(404).json({ ok: false });
  } catch (e) { console.error("[api/google]", e.message); return res.status(500).json({ ok: false, error: "server" }); }
};
