// Vercel Serverless Function: POST /api/booking
// Принимает заявку с сайта и (если заданы переменные окружения) отправляет её мастеру в Telegram.
// Переменные: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (см. .env.example). Без них заявка пишется в логи Vercel.
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "method_not_allowed" });
  }
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const rec = {
    type: b.type === "question" ? "question" : "booking",
    name: clip(b.name, 100).trim(),
    phone: clip(b.phone, 20).trim(),
    service: clip(b.service, 120),
    date: clip(b.date, 10),
    time: clip(b.time, 5),
    message: clip(b.message, 1000).trim(),
  };
  if (rec.name.length < 2 || rec.phone.replace(/\D/g, "").length < 11) {
    return res.status(400).json({ ok: false, error: "invalid" });
  }
  const text = [
    rec.type === "question" ? "Вопрос с сайта DAMELI GAPPAR" : "Новая запись на сайте DAMELI GAPPAR",
    "Имя: " + rec.name,
    "Телефон: " + rec.phone,
    rec.service && "Процедура: " + rec.service,
    rec.date && "Дата: " + rec.date.split("-").reverse().join("."),
    rec.time && "Время: " + rec.time,
    rec.message && (rec.type === "question" ? "Вопрос: " : "Комментарий: ") + rec.message,
  ].filter(Boolean).join("\n");

  console.log("[booking]", JSON.stringify(rec));
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (token && chat) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text }),
      });
      if (!r.ok) throw new Error("telegram " + r.status);
    } catch (e) {
      console.error("[booking] notify failed", e.message);
      return res.status(502).json({ ok: false, error: "notify_failed" });
    }
  }
  return res.status(200).json({ ok: true });
};
