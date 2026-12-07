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

// Вход мастера: после ввода ключа сервер выдаёт подписанную HttpOnly-cookie на 8 часов. Её принимают панель, Google Календарь и портфолио.
const COOKIE = "dg_panel", TTL = 8 * 3600;
const sign = (exp) => crypto.createHmac("sha256", String(process.env.ADMIN_KEY || "")).update("panel:" + exp).digest("hex");
const cookies = (req) => Object.fromEntries(String(((req && req.headers) || {}).cookie || "").split(";").map((s) => s.trim().split(/=(.*)/s).slice(0, 2)).filter((p) => p[0]));
function sessionOk(req) {
  if (!process.env.ADMIN_KEY) return false;
  const [exp, sig] = (cookies(req)[COOKIE] || "").split(".");
  return !!(exp && sig && +exp > Date.now() / 1000 && same(sig, sign(exp)));
}
const setSession = (res, v, maxAge) => res.setHeader("Set-Cookie", `${COOKIE}=${v}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`);
const startSession = (res) => { const exp = Math.floor(Date.now() / 1000) + TTL; setSession(res, exp + "." + sign(exp), TTL); };
// Для запросов с cookie, которые что-то меняют, нужен заголовок x-requested-with: dg (защита от подделки запроса с чужого сайта).
async function adminAuth(req) {
  const h = (req && req.headers) || {};
  if (h["x-admin-key"] === undefined && sessionOk(req)) {
    const m = String(req.method || "GET").toUpperCase();
    if (m === "GET" || m === "HEAD" || h["x-requested-with"] === "dg") return { ok: true };
    return { ok: false, status: 400, error: "bad_request" };
  }
  return adminCheck(req, h["x-admin-key"]);
}

module.exports = { clientId, hit, adminCheck, adminAuth, sessionOk, setSession, startSession, clean, cleanMultiline, same };
