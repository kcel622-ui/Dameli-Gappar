// POST /api/booking — создать запись/вопрос;  DELETE /api/booking?id=&token= — отменить запись
const crypto = require("crypto");
const { cmd } = require("./_store");
const { SLOTS, OFF_DAYS, DAYS_AHEAD, TZ_OFFSET_H } = require("./_config");
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
const fmt = (d) => d.split("-").reverse().join(".");

async function notify(text) {
  const { TELEGRAM_BOT_TOKEN: t, TELEGRAM_CHAT_ID: c } = process.env;
  if (!t || !c) return;
  try {
    await fetch(`https://api.telegram.org/bot${t}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: c, text }) });
  } catch (e) { console.error("[notify]", e.message); }
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "DELETE") {
      const { id, token } = req.query || {};
      const raw = id && (await cmd(["HGET", "bookings", String(id)]));
      const b = raw && JSON.parse(raw);
      if (!b || !token || b.token !== token) return res.status(403).json({ ok: false, error: "forbidden" });
      await cmd(["HDEL", "slots", b.date + "T" + b.time]);
      await cmd(["HDEL", "bookings", b.id]);
      await notify(`Запись ОТМЕНЕНА\n${b.name}, ${b.phone}\n${b.service}\n${fmt(b.date)} ${b.time}`);
      return res.status(200).json({ ok: true });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "POST, DELETE"); return res.status(405).json({ ok: false, error: "method_not_allowed" }); }

    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const rec = { type: b.type === "question" ? "question" : "booking", name: clip(b.name, 100).trim(), phone: clip(b.phone, 20).trim(),
      service: clip(b.service, 120), date: clip(b.date, 10), time: clip(b.time, 5), message: clip(b.message, 1000).trim() };
    if (rec.name.length < 2 || rec.phone.replace(/\D/g, "").length < 11) return res.status(400).json({ ok: false, error: "invalid" });

    let out = { ok: true };
    if (rec.type === "booking") {
      const now = new Date(Date.now() + TZ_OFFSET_H * 36e5), today = now.toISOString().slice(0, 10);
      const last = new Date(now.getTime() + DAYS_AHEAD * 864e5).toISOString().slice(0, 10);
      const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
      const past = rec.date === today && mins(rec.time) <= now.getUTCHours() * 60 + now.getUTCMinutes();
      const dt = new Date(rec.date + "T00:00:00Z");
      const off = isNaN(dt) || dt.toISOString().slice(0, 10) !== rec.date || OFF_DAYS.includes(dt.getUTCDay());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.date) || rec.date < today || rec.date > last || !SLOTS.includes(rec.time) || past || off)
        return res.status(400).json({ ok: false, error: "bad_slot" });
      rec.id = crypto.randomBytes(6).toString("hex"); rec.token = crypto.randomBytes(16).toString("hex");
      // HSETNX атомарно: если слот уже занят — вернёт 0
      if (!(await cmd(["HSETNX", "slots", rec.date + "T" + rec.time, rec.id]))) return res.status(409).json({ ok: false, error: "taken" });
      await cmd(["HSET", "bookings", rec.id, JSON.stringify(rec)]);
      out = { ok: true, id: rec.id, token: rec.token };
    }
    console.log("[booking]", JSON.stringify({ ...rec, token: undefined }));
    await notify([rec.type === "question" ? "Вопрос с сайта DAMELI GAPPAR" : "Новая запись на сайте DAMELI GAPPAR", "Имя: " + rec.name, "Телефон: " + rec.phone,
      rec.service && "Процедура: " + rec.service, rec.date && "Дата: " + fmt(rec.date), rec.time && "Время: " + rec.time,
      rec.message && (rec.type === "question" ? "Вопрос: " : "Комментарий: ") + rec.message].filter(Boolean).join("\n"));
    return res.status(200).json(out);
  } catch (e) { console.error(e); return res.status(500).json({ ok: false, error: "server" }); }
};
