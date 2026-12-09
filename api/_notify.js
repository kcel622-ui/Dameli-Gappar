// Уведомления мастеру. Только серверный код: токены берутся из переменных окружения Vercel и никогда не попадают во frontend.
//   Telegram:  TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID           (основной канал)
//   WhatsApp (необязательно): CALLMEBOT_APIKEY [+ CALLMEBOT_PHONE]  или  WA_TOKEN + WA_PHONE_ID [+ WA_TO]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MASTER_PHONE = "77713665888";

const fmtDate = (d) => String(d || "").split("-").reverse().join(".");
const fmtPhone = (p) => { const d = String(p || "").replace(/\D/g, ""); return d.length === 11 ? `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}` : String(p || ""); };
const money = (n) => String(n || 5000).replace(/\B(?=(\d{3})+$)/g, " ");
const details = (r) => [`Имя: ${r.name}`, `Телефон: ${fmtPhone(r.phone)}`, `Услуга: ${r.service}`, `Дата: ${fmtDate(r.date)}`, `Время: ${r.time}`];

const messages = {
  booked: (r) => ["✅ Новая запись — DAMELI GAPPAR", "", ...details(r), ...(r.message ? ["", "Комментарий: " + r.message] : [])].join("\n"),
  cancelled: (r) => ["❌ Запись отменена — DAMELI GAPPAR", "", ...details(r), "", "Клиент отменил запись на сайте.", ...(r.pay && (r.pay.state === "review" || r.pay.state === "paid") ? ["", `Внимание: по этой записи ${r.pay.state === "paid" ? "получена" : "заявлена"} предоплата ${money(r.pay.amount)} ₸ — решите вопрос с возвратом или переносом.`] : [])].join("\n"),
  rescheduled: (r) => ["🔁 Запись перенесена — DAMELI GAPPAR", "", `Имя: ${r.name}`, `Телефон: ${fmtPhone(r.phone)}`, `Услуга: ${r.service}`, "", `Было: ${fmtDate(r.prev.date)} ${r.prev.time}`, `Стало: ${fmtDate(r.date)} ${r.time}`].join("\n"),
  // Предоплата Kaspi (услуга «ЛЕД»)
  ledBooked: (r) => ["Новая запись на ЛЕД.", `Клиент: ${r.name}`, `Телефон: ${fmtPhone(r.phone)}`, `Дата: ${fmtDate(r.date)}`, `Время: ${r.time}`, `Предоплата: ${money(r.pay && r.pay.amount)} ₸`, "Статус: Ожидает проверки", ...(r.message ? ["", "Комментарий: " + r.message] : [])].join("\n"),
  prepaid: (r) => ["Предоплата получена!", `Клиент: ${r.name}`, `Сумма: ${money(r.pay && r.pay.amount)} ₸`, "Запись подтверждена", "", `Дата: ${fmtDate(r.date)}, ${r.time}`].join("\n"),
  question: (r) => ["💬 Вопрос с сайта — DAMELI GAPPAR", "", `Имя: ${r.name}`, `Телефон: ${fmtPhone(r.phone)}`, "", "Вопрос: " + r.message].join("\n"),
};

// Возвращает true (доставлено), false (ошибка), null (канал не настроен). Никогда не бросает исключений.
async function telegram(text) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!token || !chat) return null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let r, j;
    try {
      r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
        signal: AbortSignal.timeout(7000),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) {
      // Сетевая ошибка/таймаут: сообщение могло уйти, поэтому НЕ повторяем (иначе возможен дубль).
      console.error("[telegram] network error:", e.name);
      return false;
    }
    if (r.ok && j.ok) return true;
    console.error("[telegram] failed:", r.status, j.error_code || "", j.description || "");
    // Повтор один раз только если Telegram явно ответил «слишком часто» или 5xx (сообщение точно не доставлено).
    if (attempt === 1 && (r.status === 429 || r.status >= 500)) { await sleep(Math.min((j.parameters && j.parameters.retry_after) || 1, 2) * 1000); continue; }
    return false; // 400/401/403 и т.п.: повтор бесполезен (неверный токен/чат, бот не запущен)
  }
  return false;
}

async function whatsapp(text) {
  const e = process.env, jobs = [];
  const run = (name, p) => p.then((r) => { if (!r.ok) console.error("[" + name + "] failed:", r.status); }).catch((x) => console.error("[" + name + "] network error:", x.name));
  const sig = () => ({ signal: AbortSignal.timeout(7000) });
  if (e.CALLMEBOT_APIKEY) jobs.push(run("callmebot", fetch("https://api.callmebot.com/whatsapp.php?phone=" + encodeURIComponent(e.CALLMEBOT_PHONE || MASTER_PHONE) + "&text=" + encodeURIComponent(text) + "&apikey=" + encodeURIComponent(e.CALLMEBOT_APIKEY), sig())));
  if (e.WA_TOKEN && e.WA_PHONE_ID) jobs.push(run("whatsapp", fetch(`https://graph.facebook.com/v21.0/${e.WA_PHONE_ID}/messages`, { method: "POST", ...sig(),
    headers: { Authorization: "Bearer " + e.WA_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: e.WA_TO || MASTER_PHONE, type: "text", text: { body: text } }) })));
  await Promise.all(jobs);
}

// kind: "booked" | "cancelled" | "question"
async function notify(kind, rec) {
  const text = messages[kind](rec);
  const [tg] = await Promise.all([telegram(text), whatsapp(text)]);
  return tg;
}
// Произвольное служебное сообщение (например, «календарь отключился»).
async function sendText(text) { return (await Promise.all([telegram(text), whatsapp(text)]))[0]; }
module.exports = { notify, messages, sendText };
