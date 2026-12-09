// Панель мастера: управление записями. Вход по ключу один раз → подписанная HttpOnly-cookie на 8 часов (ключ в браузере не хранится).
//   POST /api/admin?action=login   {key}
//   POST /api/admin?action=logout
//   GET  /api/admin?action=list
//   POST /api/admin?action=cancel  {id}
//   POST /api/admin?action=add     {name, phone?, service, date, time, message?}   — запись «с руки»
//   POST /api/admin?action=confirmpay {id}                                         — владелец подтверждает, что предоплата поступила
//   POST /api/admin?action=move    {id, date, time}
// Все изменения (кроме входа) требуют заголовок x-requested-with: dg — защита от подделки запроса с чужих сайтов.
const crypto = require("crypto");
const { cmd } = require("./_store");
const { gsync, externalEvents } = require("./_google");
const { notify } = require("./_notify");
const { clientId, hit, adminCheck, sessionOk, setSession, startSession, clean, cleanMultiline } = require("./_guard");

const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
const body = (req) => { try { return typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}; } catch (e) { return {}; } };
const dateOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
const timeOk = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const save = (b) => cmd(["HSET", "bookings", b.id, JSON.stringify(b)]);
const all = async () => { const flat = (await cmd(["HGETALL", "bookings"])) || [], out = []; for (let i = 1; i < flat.length; i += 2) { try { out.push(JSON.parse(flat[i])); } catch (e) {} } return out; };
const pub = (b) => ({ id: b.id, name: b.name, phone: b.phone || "", service: b.service, date: b.date, time: b.time, message: b.message || "", status: b.status || "active", manual: !!b.manual, createdAt: b.createdAt, pay: b.pay ? { state: b.pay.state, amount: b.pay.amount, claimedAt: b.pay.claimedAt || null, paidAt: b.pay.paidAt || null } : null });
const freeSlot = async (slot, id) => { if ((await cmd(["HGET", "slots", slot])) === id) await cmd(["HDEL", "slots", slot]); };

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const action = String((req.query || {}).action || "");
  try {
    if (action === "login" && req.method === "POST") {
      const r = await adminCheck(req, clip(body(req).key, 200));
      if (!r.ok) return res.status(r.status).json({ ok: false, error: r.error });
      startSession(res);
      return res.status(200).json({ ok: true });
    }
    if (action === "logout" && req.method === "POST") { setSession(res, "", 0); return res.status(200).json({ ok: true }); }
    if (!sessionOk(req)) return res.status(401).json({ ok: false, error: "unauthorized" });
    if (await hit("panel:" + clientId(req), 240, 600)) return res.status(429).json({ ok: false, error: "too_many" });

    if (action === "list" && req.method === "GET") {
      const items = (await all()).filter((b) => b.status !== "hold" && b.status !== "expired").map(pub).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      const external = (await externalEvents().catch(() => [])).map((e) => ({ ...e, external: true }));
      return res.status(200).json({ ok: true, items, external });
    }
    if (req.method !== "POST" || req.headers["x-requested-with"] !== "dg") return res.status(400).json({ ok: false, error: "bad_request" });
    const p = body(req);

    if (action === "cancel") {
      const raw = await cmd(["HGET", "bookings", clip(p.id, 40)]), b = raw && JSON.parse(raw);
      if (!b) return res.status(404).json({ ok: false, error: "not_found" });
      if (b.status !== "cancelled") {
        b.status = "cancelled"; b.cancelledAt = new Date().toISOString(); b.cancelledBy = "master";
        await save(b); await freeSlot(b.date + "T" + b.time, b.id); await gsync(b.id);
      }
      return res.status(200).json({ ok: true });
    }
    if (action === "confirmpay") {
      const raw = await cmd(["HGET", "bookings", clip(p.id, 40)]), b = raw && JSON.parse(raw);
      if (!b || !b.pay) return res.status(404).json({ ok: false, error: "not_found" });
      if (b.status !== "active") return res.status(409).json({ ok: false, error: b.status === "cancelled" ? "cancelled" : "not_claimed" });
      if (b.pay.state === "paid") return res.status(200).json({ ok: true, already: true });
      if (b.pay.state !== "review") return res.status(409).json({ ok: false, error: "not_claimed" });
      const lock = b.id + ":paid";
      if (!(await cmd(["HSETNX", "paylock", lock, new Date().toISOString()]))) return res.status(200).json({ ok: true, already: true }); // двойной клик: одно уведомление
      b.pay.state = "paid"; b.pay.paidAt = new Date().toISOString();
      try { await save(b); } catch (e) { await cmd(["HDEL", "paylock", lock]).catch(() => {}); throw e; }
      const [sent] = await Promise.all([notify("prepaid", b), gsync(b.id)]);
      return res.status(200).json({ ok: true, notified: sent === true });
    }
    if (action === "move") {
      const raw = await cmd(["HGET", "bookings", clip(p.id, 40)]), b = raw && JSON.parse(raw), nd = clip(p.date, 10), nt = clip(p.time, 5);
      if (!b) return res.status(404).json({ ok: false, error: "not_found" });
      if (b.status === "cancelled") return res.status(409).json({ ok: false, error: "cancelled" });
      if (!dateOk(nd) || !timeOk(nt)) return res.status(400).json({ ok: false, error: "bad_slot" });
      const old = b.date + "T" + b.time, nw = nd + "T" + nt;
      if (old === nw) return res.status(200).json({ ok: true });
      if (!(await cmd(["HSETNX", "slots", nw, b.id]))) return res.status(409).json({ ok: false, error: "taken" });
      b.date = nd; b.time = nt; b.movedAt = new Date().toISOString(); b.moves = (b.moves || 0) + 1;
      try { await save(b); } catch (e) { await cmd(["HDEL", "slots", nw]).catch(() => {}); throw e; }
      await freeSlot(old, b.id); await gsync(b.id);
      return res.status(200).json({ ok: true });
    }
    if (action === "add") {
      const rec = { type: "booking", name: clean(p.name, 100), phone: clip(p.phone, 20).replace(/[^\d+]/g, ""), service: clean(p.service, 120),
        date: clip(p.date, 10), time: clip(p.time, 5), message: cleanMultiline(p.message, 1000) };
      if (rec.name.length < 2 || !rec.service || !dateOk(rec.date) || !timeOk(rec.time)) return res.status(400).json({ ok: false, error: "invalid" });
      rec.id = crypto.randomBytes(6).toString("hex"); rec.token = crypto.randomBytes(16).toString("hex");
      rec.status = "active"; rec.manual = true; rec.createdAt = new Date().toISOString(); rec.gcal = { status: "pending" };
      const slot = rec.date + "T" + rec.time;
      if (!(await cmd(["HSETNX", "slots", slot, rec.id]))) return res.status(409).json({ ok: false, error: "taken" });
      try { await save(rec); } catch (e) { await cmd(["HDEL", "slots", slot]).catch(() => {}); throw e; }
      await gsync(rec.id);
      return res.status(200).json({ ok: true, id: rec.id });
    }
    return res.status(400).json({ ok: false, error: "bad_request" });
  } catch (e) { console.error("[api/admin]", e.message); return res.status(500).json({ ok: false, error: "server" }); }
};
