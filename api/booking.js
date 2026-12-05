// POST /api/booking — создать запись (или отправить вопрос);  DELETE /api/booking?id=&token= — отменить запись.
// Уведомление в Telegram уходит ТОЛЬКО после того, как запись реально создана/отменена в хранилище, и ровно один раз.
const crypto = require("crypto");
const { cmd } = require("./_store");
const { notify } = require("./_notify");
const { SLOTS, OFF_DAYS, DAYS_AHEAD, TZ_OFFSET_H } = require("./_config");
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    // ---------- Отмена ----------
    if (req.method === "DELETE") {
      const { id, token } = req.query || {};
      const raw = id && (await cmd(["HGET", "bookings", String(id)]));
      const b = raw && JSON.parse(raw);
      if (!b || !token || !same(b.token, token)) return res.status(403).json({ ok: false, error: "forbidden" });
      // Атомарно «забираем» запись: HDEL вернёт 1 только одному из параллельных запросов — значит, и уведомление уйдёт одно.
      if (!(await cmd(["HDEL", "bookings", b.id]))) return res.status(200).json({ ok: true, already: true });
      try {
        await cmd(["HDEL", "slots", b.date + "T" + b.time]);
      } catch (e) {
        await cmd(["HSET", "bookings", b.id, raw]).catch(() => {}); // не удалось освободить слот — возвращаем запись, чтобы можно было повторить
        throw e;
      }
      console.log("[cancel]", b.id, b.date, b.time);
      const sent = await notify("cancelled", b);
      return res.status(200).json({ ok: true, notified: sent === true });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "POST, DELETE"); return res.status(405).json({ ok: false, error: "method_not_allowed" }); }

    // ---------- Новая запись / вопрос ----------
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const rec = { type: b.type === "question" ? "question" : "booking", name: clip(b.name, 100).trim(), phone: clip(b.phone, 20).trim(),
      service: clip(b.service, 120), date: clip(b.date, 10), time: clip(b.time, 5), message: clip(b.message, 1000).trim() };
    if (rec.name.length < 2 || rec.phone.replace(/\D/g, "").length < 11) return res.status(400).json({ ok: false, error: "invalid" });

    if (rec.type === "question") {
      if (!rec.message) return res.status(400).json({ ok: false, error: "invalid" });
      const sent = await notify("question", rec);
      return res.status(200).json({ ok: true, notified: sent === true });
    }

    const now = new Date(Date.now() + TZ_OFFSET_H * 36e5), today = now.toISOString().slice(0, 10);
    const last = new Date(now.getTime() + DAYS_AHEAD * 864e5).toISOString().slice(0, 10);
    const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    const past = rec.date === today && mins(rec.time) <= now.getUTCHours() * 60 + now.getUTCMinutes();
    const dt = new Date(rec.date + "T00:00:00Z");
    const off = isNaN(dt) || dt.toISOString().slice(0, 10) !== rec.date || OFF_DAYS.includes(dt.getUTCDay());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.date) || rec.date < today || rec.date > last || !SLOTS.includes(rec.time) || past || off)
      return res.status(400).json({ ok: false, error: "bad_slot" });
    if (!rec.service) return res.status(400).json({ ok: false, error: "invalid" });

    rec.id = crypto.randomBytes(6).toString("hex"); rec.token = crypto.randomBytes(16).toString("hex");
    const slot = rec.date + "T" + rec.time;
    // HSETNX атомарно: если слот уже занят — вернёт 0, уведомления не будет
    if (!(await cmd(["HSETNX", "slots", slot, rec.id]))) return res.status(409).json({ ok: false, error: "taken" });
    try {
      await cmd(["HSET", "bookings", rec.id, JSON.stringify(rec)]);
    } catch (e) {
      await cmd(["HDEL", "slots", slot]).catch(() => {}); // запись не сохранилась — освобождаем слот
      throw e;
    }
    console.log("[booking]", rec.id, rec.date, rec.time);
    const sent = await notify("booked", rec); // запись уже сохранена; сбой Telegram не отменяет её
    return res.status(200).json({ ok: true, id: rec.id, token: rec.token, notified: sent === true });
  } catch (e) { console.error("[api/booking]", e.message); return res.status(500).json({ ok: false, error: "server" }); }
};
