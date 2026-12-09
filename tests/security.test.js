// Запуск: npm test — проверки защиты (ограничение частоты, подбор ключа, ловушка для ботов, очистка текста, публичные файлы, заголовки)
const fs = require("fs"), path = require("path"), os = require("os"), ROOT = path.join(__dirname, "..");
const DF = path.join(os.tmpdir(), "dg_sec_test.json"); process.env.DATA_FILE = DF; fs.rmSync(DF, { force: true });
delete process.env.NODE_ENV; process.env.ADMIN_KEY = "correct-horse-battery-staple-1234"; delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.GOOGLE_CLIENT_ID; process.env.CLOUDINARY_CLOUD_NAME = "c"; process.env.CLOUDINARY_API_KEY = "k"; process.env.CLOUDINARY_API_SECRET = "s";
global.fetch = async () => { throw new Error("network blocked in test"); };
const ce = console.error, cl = console.log; console.error = (...a) => { if (process.env.SEC_DEBUG) ce(...a); }; console.log = () => {};
require(ROOT+"/api/_config.js").PREPAY.service="(в этом тесте предоплата отключена)"; // эти тесты проверяют обычную запись; предоплата — в tests/prepay.test.js
const booking = require(ROOT + "/api/booking.js"), gallery = require(ROOT + "/api/gallery.js"), act = require(ROOT + "/api/google/[action].js"), g = require(ROOT + "/api/_guard.js");
const store = require(ROOT + "/api/_store.js");
const R = () => ({ s: 0, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.s = c; return this; }, json(o) { this.o = o; }, end() {}, });
const call = async (h, req) => { const r = R(); await h({ headers: {}, query: {}, ...req }, r); return r; };
const nextWd = (n) => { const d = new Date(Date.now() + 5 * 36e5 + 864e5); let k = 0; for (;;) { const w = d.getUTCDay(); if (w > 0 && w < 6) { if (k === n) return d.toISOString().slice(0, 10); k++; } d.setUTCDate(d.getUTCDate() + 1); } };
const B = (i, x = {}) => ({ type: "booking", name: "Айгерим", phone: "+7700123" + String(4000 + i), service: "LED наращивание (любой объём)", date: nextWd(Math.floor(i / 4)), time: ["10:30", "13:00", "15:00", "17:00"][i % 4], message: "", ...x });
const ip = (a) => ({ "x-real-ip": a });
let pass = 0, total = 0; const ok = (c, m) => { total++; if (c) pass++; cl(c ? "PASS" : "FAIL", m); };

(async () => {
  // услуга вне списка
  let r = await call(booking, { method: "POST", headers: ip("9.0.0.1"), body: B(0, { service: "Любая чужая услуга" }) });
  ok(r.s === 400, "1. услуга не из прайса отклоняется (400)");
  // ловушка для ботов
  const before = Object.keys((await store.cmd(["HGETALL", "bookings"])) || []).length;
  r = await call(booking, { method: "POST", headers: ip("9.0.0.2"), body: B(1, { website: "http://spam.example" }) });
  const after = Object.keys((await store.cmd(["HGETALL", "bookings"])) || []).length;
  ok(r.s === 200 && before === after, "2. скрытое поле заполнено (бот): ответ 200, но запись не создана");
  // очистка текста
  r = await call(booking, { method: "POST", headers: ip("9.0.0.3"), body: B(2, { name: "Ann https://evil.example", message: "купи тут www.spam.com или t.me/xyz‮" }) });
  const flat = await store.cmd(["HGETALL", "bookings"]); const rec = JSON.parse(flat.filter((x, i) => i % 2).map((x) => x).find((x) => x.includes("Ann")) || "{}"); console.error(JSON.stringify(rec));
  ok(r.s === 200 && !/evil|spam|t\.me|‮/.test(rec.name + rec.message), "3. ссылки и скрытые управляющие символы вырезаны из имени и комментария");
  // лимит запросов: 8 в час с одного адреса
  const codes = []; for (let i = 0; i < 10; i++) codes.push((await call(booking, { method: "POST", headers: ip("9.0.0.4"), body: B(10 + i, { service: "LED" }) })).s);
  ok(codes.includes(429) && codes.indexOf(429) <= 8, "4. больше 8 записей в час с одного адреса -> 429 (" + codes.join(",") + ")");
  r = await call(booking, { method: "POST", headers: ip("9.0.0.5"), body: B(30) });
  ok(r.s === 200, "5. другой адрес не блокируется");
  // не больше 3 активных записей на номер
  const same = []; for (let i = 0; i < 5; i++) same.push((await call(booking, { method: "POST", headers: ip("9.1.0." + i), body: B(40 + i, { phone: "+77009998877" }) })).s);
  ok(same.filter((c) => c === 200).length === 3 && same.includes(429), "6. не больше 3 активных записей на один номер (" + same.join(",") + ")");
  // подбор токена отмены
  const tk = []; for (let i = 0; i < 24; i++) tk.push((await call(booking, { method: "DELETE", headers: ip("9.2.0.1"), query: { id: "abc", token: "x" + i } })).s);
  ok(tk.every((c) => c === 403), "7. неверный токен отмены всегда 403, данные записи не раскрываются");
  // подбор ключа администратора
  const t0 = Date.now(), st = []; for (let i = 0; i < 10; i++) st.push((await call(act, { method: "GET", headers: { ...ip("9.3.0.1"), "x-admin-key": "bad" + i }, query: { action: "status" } })).s);
  ok(st.slice(0, 8).every((c) => c === 401) && st[9] === 429, "8. после 8 неверных ключей админка блокируется (429): " + st.join(","));
  r = await call(act, { method: "GET", headers: { ...ip("9.3.0.1"), "x-admin-key": process.env.ADMIN_KEY }, query: { action: "status" } });
  ok(r.s === 429, "9. и верный ключ с заблокированного адреса не принимается");
  r = await call(act, { method: "GET", headers: { ...ip("9.3.0.2"), "x-admin-key": process.env.ADMIN_KEY }, query: { action: "status" } });
  ok(r.s === 200 && r.o.weakKey === false, "10. верный ключ с другого адреса принимается");
  r = await call(gallery, { method: "POST", headers: { ...ip("9.3.0.3") } });
  ok(r.s === 401, "11. загрузка в галерею без ключа запрещена");
  for (const bad of ["dameli-gappar/../secret", "dameli-gappar/a b", "other/x", "dameli-gappar/%2e%2e/x"]) {
    r = await call(gallery, { method: "DELETE", headers: { ...ip("9.3.0.4"), "x-admin-key": process.env.ADMIN_KEY }, body: { publicId: bad, type: "image" } });
    if (r.s !== 400) { ok(false, "12. publicId отклоняется: " + bad + " -> " + r.s); }
  }
  ok(true, "12. подозрительные publicId (.., пробелы, чужая папка) отклоняются");
  // файлы и заголовки
  const pub = []; (function w(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? w(path.join(d, f.name)) : pub.push(path.relative(path.join(ROOT, "public"), path.join(d, f.name))); })(path.join(ROOT, "public"));
  ok(!pub.some((f) => /readme|test|dev-server|package|\.env|env\.example|\.json$|\.md$|\.test\./i.test(f)), "13. в публичной папке нет README, тестов, package.json, .env: " + pub.filter((f) => !f.startsWith("img")).join(" "));
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")), hs = Object.fromEntries(v.headers.find((h) => h.source === "/(.*)").headers.map((h) => [h.key, h.value]));
  ok(v.outputDirectory === "public", "14. Vercel отдаёт только папку public");
  ok(/frame-ancestors 'none'/.test(hs["Content-Security-Policy"]) && hs["X-Frame-Options"] === "DENY" && /script-src 'self'(;|$)/.test(hs["Content-Security-Policy"]) && !/unsafe-eval/.test(hs["Content-Security-Policy"]), "15. CSP: скрипты только свои, нет eval, нельзя встраивать сайт в чужие страницы");
  ok(/includeSubDomains/.test(hs["Strict-Transport-Security"]) && hs["Cross-Origin-Opener-Policy"] === "same-origin" && hs["X-Content-Type-Options"] === "nosniff", "16. HSTS, COOP, nosniff включены");
  const secret = /(AKIA[0-9A-Z]{16}|sk_live_|\b\d{8,10}:[A-Za-z0-9_-]{30,}|GOCSPX-|client_secret\s*[:=]\s*['"][^'"]{8,})/;
  const allFe = pub.filter((f) => /\.(js|html|css)$/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, "public", f), "utf8")).join("\n");
  ok(!secret.test(allFe) && !/process\.env|ADMIN_KEY\s*=/.test(allFe), "17. в публичном коде нет секретов и переменных окружения");
  console.log = cl; console.log("\nИтого: " + pass + "/" + total); process.exit(pass === total ? 0 : 1);
})();
