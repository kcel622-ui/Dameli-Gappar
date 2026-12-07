// Защита API: ограничение частоты запросов, блокировка подбора ключа администратора, очистка пользовательского текста.
// Ничего персонального не хранится: IP превращается в необратимый хэш с секретной «солью», счётчики живут ограниченное время.
const crypto = require("crypto");
const { cmd } = require("./_store");
const same = (a, b) => { a = Buffer.from(String(a || "")); b = Buffer.from(String(b || "")); return a.length === b.length && crypto.timingSafeEqual(a, b); };

const salt = () => process.env.GOOGLE_TOKEN_SECRET || process.env.ADMIN_KEY || process.env.CRON_SECRET || "dg-salt";
function clientId(req) {
  const h = (req && req.headers) || {};
  const ip = String(h["x-real-ip"] || String(h["x-forwarded-for"] || "").split(",")[0] || (req && req.socket && req.socket.remoteAddress) || "?").trim();
  return crypto.createHash("sha256").update(salt() + "|" + ip).digest("hex").slice(0, 20);
}
// Возвращает true, если лимит превышен. При сбое хранилища пропускает (сайт не должен падать из-за защиты).
async function hit(key, limit, windowSec) {
  if (process.env.NODE_ENV === "test") return false; // только для автотестов (на Vercel NODE_ENV всегда production)
  try {
    const n = await cmd(["INCR", "rl:" + key]);
    if (n === 1) await cmd(["EXPIRE", "rl:" + key, String(windowSec)]);
    return n > limit;
  } catch (e) { return false; }
}

// Проверка ключа администратора с блокировкой подбора: 8 неверных попыток за 15 минут с одного адреса = блок на 15 минут.
async function adminCheck(req, headerValue) {
  const key = process.env.ADMIN_KEY;
  if (!key) return { ok: false, status: 503, error: "admin_not_configured" };
  const id = clientId(req), bucket = "adm:" + id;
  const failed = process.env.NODE_ENV === "test" ? 0 : await cmd(["GET", "rl:" + bucket]).catch(() => 0);
  if (+failed >= 8) return { ok: false, status: 429, error: "too_many_attempts" };
  if (same(headerValue, key)) return { ok: true };
  await hit(bucket, 8, 900);
  await new Promise((r) => setTimeout(r, 400));
  return { ok: false, status: 401, error: "unauthorized" };
}

// Пользовательский текст: убираем управляющие символы, ссылки и «разметку», обрезаем длину.
const URLISH = /(?:https?:\/\/|www\.|\b(?:t|wa)\.me\/|\b[a-z0-9-]+\.(?:com|ru|kz|net|org|info|xyz|top|site|online|link|cc|me|ly|io)\b)[^\s]*/gi;
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "").replace(URLISH, "[ссылка удалена]").replace(/\s+/g, " ").trim().slice(0, n);
const cleanMultiline = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "").replace(URLISH, "[ссылка удалена]").replace(/[ \t]+/g, " ").trim().slice(0, n);

module.exports = { clientId, hit, adminCheck, clean, cleanMultiline, same };
