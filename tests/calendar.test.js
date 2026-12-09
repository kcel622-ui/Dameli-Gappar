process.env.NODE_ENV="test";
// Запуск: npm test — проверка синхронизации с Google Calendar. Google, OAuth и Telegram подменены, сеть и реальные ключи не нужны.
const fs = require("fs"), path = require("path"), os = require("os"), ROOT = path.join(__dirname, "..");
const DF = path.join(os.tmpdir(), "dg_gcal_test.json"); process.env.DATA_FILE = DF; fs.rmSync(DF, { force: true });
Object.assign(process.env, { ADMIN_KEY: "adm-secret", SITE_URL: "https://dameli.example", GCAL_RETRY_MS: "1", TELEGRAM_BOT_TOKEN: "111:TGTOKEN", TELEGRAM_CHAT_ID: "42", CRON_SECRET: "cron-secret" });
const store = require(ROOT + "/api/_store.js"); const raw = store.cmd;
require(ROOT + "/api/_config.js").PREPAY.service = "(в этом тесте предоплата отключена)"; // предоплата — в tests/prepay.test.js
const g = require(ROOT + "/api/_google.js"), booking = require(ROOT + "/api/booking.js"), act = require(ROOT + "/api/google/[action].js"), slotsApi = require(ROOT + "/api/slots.js");

// ---------- фальшивые Google / OAuth / Telegram ----------
const G = { events: new Map(), calls: [], at: 0, rt: "RT-SECRET-1", nextRT: "RT-SECRET-1", revokedRefresh: false, fail: [], force401: 0, refreshes: 0, revoked: 0, tg: [] };
const R = (status, json) => ({ ok: status < 300, status, json: async () => { if (json === undefined) throw new Error("empty"); return json; } });
global.fetch = async (url, o = {}) => {
  url = String(url); const method = o.method || "GET", body = o.body && typeof o.body === "string" && o.body[0] === "{" ? JSON.parse(o.body) : o.body;
  if (url.includes("api.telegram.org")) { G.tg.push(body.text); return R(200, { ok: true }); }
  if (url.includes("oauth2.googleapis.com/revoke")) { G.revoked++; return R(200, {}); }
  if (url.includes("oauth2.googleapis.com/token")) {
    const p = new URLSearchParams(body);
    if (p.get("grant_type") === "authorization_code") return p.get("code") === "GOODCODE" ? (G.rt = G.nextRT, R(200, { access_token: "AT" + ++G.at, refresh_token: G.rt, expires_in: 3600 })) : R(400, { error: "invalid_grant" });
    G.refreshes++; if (G.revokedRefresh || p.get("refresh_token") !== G.rt) return R(400, { error: "invalid_grant" });
    return R(200, { access_token: "AT" + ++G.at, expires_in: 3600 });
  }
  if (url.includes("/calendar/v3/calendars/primary")) {
    if (o.headers.Authorization !== "Bearer AT" + G.at) return R(401, { error: { message: "bad token" } });
    if (G.force401 > 0) { G.force401--; return R(401, { error: { message: "expired" } }); }
    const f = G.fail.shift(); if (f) return R(f.status, { error: { message: "injected", errors: [{ reason: f.reason || "backendError" }] } });
    const m = url.split("/calendars/primary")[1], id = (m.match(/^\/events\/([^?]+)/) || [])[1]; G.calls.push(method + " " + (id || m));
    if (method === "GET") return R(200, { items: [] });
    if (method === "POST") { if (G.events.has(body.id)) return R(409, { error: { message: "exists" } }); G.events.set(body.id, { ...body }); return R(200, G.events.get(body.id)); }
    const ev = G.events.get(id);
    if (method === "PATCH") { if (!ev) return R(404, { error: { message: "nf" } }); Object.assign(ev, body); return R(200, ev); }
    if (method === "DELETE") { if (!ev || ev.status === "cancelled") return R(410, { error: { message: "gone" } }); ev.status = "cancelled"; return R(204); }
  }
  throw new Error("unexpected fetch " + url);
};
const logs = []; const cl = console.log, ce = console.error; console.log = (...a) => logs.push(a.join(" ")); console.error = (...a) => logs.push(a.join(" "));

// ---------- помощники ----------
const Res = () => ({ s: 200, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.s = c; return this; }, json(o) { this.o = o; }, end() { this.ended = true; }, set statusCode(c) { this.s = c; } });
const call = async (h, req) => { const r = Res(); await h(req, r); return r; };
const post = (b) => call(booking, { method: "POST", body: b }), patch = (id, token, b) => call(booking, { method: "PATCH", query: { id, token }, body: b }), del = (id, token) => call(booking, { method: "DELETE", query: { id, token } });
const adm = (action, method = "POST", key = "adm-secret") => call(act, { method, query: { action }, headers: { "x-admin-key": key, host: "dameli.example" } });
const wd = (n) => { const d = new Date(Date.now() + 5 * 36e5 + 864e5); let k = 0; for (;;) { const w = d.getUTCDay(); if (w > 0 && w < 6) { if (k === n) return d.toISOString().slice(0, 10); k++; } d.setUTCDate(d.getUTCDate() + 1); } };
const B = (date, time, x = {}) => ({ type: "booking", name: "Айгерим", phone: "+77001234567", service: "LED наращивание (любой объём)", date, time, message: "", ...x });
const rec = async (id) => JSON.parse(await raw(["HGET", "bookings", id])); const slots = async () => (await raw(["HGETALL", "slots"])).filter((_, i) => i % 2 === 0);
const live = () => [...G.events.values()].filter((e) => e.status !== "cancelled"); const tg = (s) => G.tg.filter((t) => t.includes(s)).length;
let pass = 0, total = 0; const ok = (c, m) => { total++; if (c) pass++; cl((c ? "PASS " : "FAIL ") + m); };
const D = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(wd), fmt = (d) => d.split("-").reverse().join(".");

(async () => {
  // 0. Google не настроен — сайт работает как раньше
  let r = await post(B(D[0], "10:30")); const X1 = r.o;
  ok(r.s === 200 && G.calls.length === 0 && tg("Новая запись") === 1, "0. Google не настроен: запись создаётся, Telegram отправлен, обращений к Google нет");
  Object.assign(process.env, { GOOGLE_CLIENT_ID: "cid", GOOGLE_CLIENT_SECRET: "csecret" });
  // 1. Google настроен, но не подключён
  r = await post(B(D[0], "13:00", { name: "Дана" })); const X2 = r.o;
  ok(r.s === 200 && (await rec(X2.id)).gcal.status === "pending" && G.calls.length === 0, "1. календарь не подключён: запись сохранена, статус синхронизации «pending»");
  // 2. доступ к админке
  ok((await adm("status", "GET", "")).s === 401 && (await adm("status", "GET", "wrong")).s === 401 && (await adm("sync", "POST", "wrong")).s === 401, "2. без ключа ADMIN_KEY админ-действия недоступны (401)");
  const st0 = await adm("status", "GET"); ok(st0.s === 200 && st0.o.connection.state === "not_connected" && st0.o.configured, "   статус: не подключён");
  // 3. OAuth
  const url = new URL((await adm("connect")).o.url), q = Object.fromEntries(url.searchParams);
  ok(url.host === "accounts.google.com" && q.scope === "https://www.googleapis.com/auth/calendar.events" && q.access_type === "offline" && q.prompt === "consent" && q.redirect_uri === "https://dameli.example/api/google/callback", "3. OAuth: минимальный scope calendar.events, offline-доступ, верный redirect_uri");
  let cb = await call(act, { method: "GET", query: { action: "callback", code: "GOODCODE", state: "forged.state" }, headers: {} });
  ok(cb.s === 302 && cb.h.Location.includes("error=bad_state"), "   поддельный state отклонён (защита от CSRF)");
  cb = await call(act, { method: "GET", query: { action: "callback", code: "BAD", state: q.state }, headers: {} }); ok(cb.h.Location.includes("error=invalid_grant"), "   неверный код -> ошибка, токен не сохранён");
  const q2 = Object.fromEntries(new URL((await adm("connect")).o.url).searchParams);
  cb = await call(act, { method: "GET", query: { action: "callback", code: "GOODCODE", state: q2.state }, headers: {} });
  const stored = await raw(["HGET", "google", "oauth"]);
  ok(cb.h.Location.includes("connected=1") && stored.startsWith("v1.") && !stored.includes("RT-SECRET") && g.dec(stored).refresh_token === "RT-SECRET-1", "   после согласия refresh-токен сохранён ТОЛЬКО в зашифрованном виде");
  ok((await adm("status", "GET")).o.connection.state === "connected" && (await adm("test")).o.ok, "   статус «подключён», проверка подключения проходит");
  // 4. разовая синхронизация существующих записей
  const dl = D[2]; await raw(["HSETNX", "slots", dl + "T15:00", "aaaaaaaaaaaa"]); await raw(["HSET", "bookings", "aaaaaaaaaaaa", JSON.stringify({ id: "aaaaaaaaaaaa", token: "t", name: "Старая", phone: "+77005550000", service: "LED", date: dl, time: "15:00", message: "" })]);
  await raw(["HSET", "bookings", "bbbbbbbbbbbb", JSON.stringify({ id: "bbbbbbbbbbbb", token: "t", name: "Прошлая", phone: "+77005550001", service: "LED", date: "2020-01-01", time: "13:00", message: "" })]);
  let sy = (await adm("sync")).o; const posts = () => G.calls.filter((c) => c.startsWith("POST")).length;
  ok(sy.synced === 3 && live().length === 3 && !G.events.has("dgbbbbbbbbbbbb") && posts() === 3, "4. «синхронизировать»: добавлены 3 будущие записи (2 ожидавших + 1 старая без статуса), прошедшая пропущена");
  sy = (await adm("sync")).o; ok(sy.processed === 0 && live().length === 3 && posts() === 3, "   повторная синхронизация ничего не дублирует");
  // 5. новая запись -> событие
  G.tg.length = 0; r = await post(B(D[1], "13:00", { message: "натуральный эффект" })); const B1 = r.o, ev = G.events.get("dg" + B1.id);
  ok(r.s === 200 && ev && live().length === 4, "5. новая запись появляется в Google Calendar");
  ok(ev.summary === "DAMELI GAPPAR — Айгерим", "   название: «DAMELI GAPPAR — Имя»");
  ok(ev.description === `Имя клиента: Айгерим\nНомер телефона: +77001234567\nУслуга: LED наращивание (любой объём)\nДата: ${fmt(D[1])}\nВремя: 13:00\nКомментарий: натуральный эффект`, "   описание содержит имя, телефон, услугу, дату, время");
  ok(ev.start.dateTime === D[1] + "T13:00:00" && ev.start.timeZone === "Asia/Almaty" && ev.end.timeZone === "Asia/Almaty" && ev.end.dateTime === D[1] + "T15:00:00", "   время 13:00, часовой пояс Asia/Almaty, длительность 120 мин");
  ok([...G.events.values()].every((e) => e.start.timeZone === "Asia/Almaty" && !/Z|\+/.test(e.start.dateTime)), "   у всех событий пояс Asia/Almaty, без UTC-смещений");
  const rr = await rec(B1.id); ok(rr.gcal.status === "synced" && rr.gcal.eventId === "dg" + B1.id, "   Event ID сохранён в записи, статус «synced»");
  ok(tg("Новая запись") === 1, "   Telegram-уведомление по-прежнему приходит ровно 1 раз");
  const e30 = g.eventBody({ ...rr, service: "Консультация" }), e60 = g.eventBody({ ...rr, service: "Чужое снятие ресниц" }), eNew = g.eventBody({ ...rr, service: "Что-то новое" });
  ok(e30.end.dateTime === D[1] + "T13:30:00" && e60.end.dateTime === D[1] + "T14:00:00" && eNew.end.dateTime === D[1] + "T15:00:00", "   длительность по услуге (30/60 мин) и значение по умолчанию (120)");
  // 6. дубликаты
  const n = live().length, p0 = posts(); await g.reconcile(B1.id); await g.reconcile(B1.id);
  const lost = await rec(B1.id); lost.gcal = { status: "pending" }; await raw(["HSET", "bookings", B1.id, JSON.stringify(lost)]); await g.reconcile(B1.id); // потеряли отметку о синхронизации
  ok(live().length === n && posts() === p0 + 1 && (await rec(B1.id)).gcal.status === "synced", "6. повторная обработка (даже после потери отметки) не создаёт дубликатов: событие найдено и обновлено");
  const dup = await Promise.all([g.reconcile(B1.id), g.reconcile(B1.id), g.reconcile(B1.id)]); ok(live().length === n, "   три параллельные синхронизации -> по-прежнему одно событие");
  // 7. перенос
  G.tg.length = 0; const np = posts();
  ok((await patch(B1.id, "bad", { date: D[3], time: "15:00" })).s === 403, "7. перенос с неверным ключом -> 403");
  ok((await patch(B1.id, B1.token, { date: D[3], time: "10:00" })).s === 400 && (await patch(B1.id, B1.token, { date: D[3] === D[3] ? "2026-12-12" : "", time: "13:00" })).s === 400, "   перенос на неразрешённое время/выходной -> 400");
  ok((await patch(B1.id, B1.token, { date: D[0], time: "13:00" })).s === 409, "   перенос на занятый слот -> 409");
  r = await patch(B1.id, B1.token, { date: D[3], time: "15:00" }); const ev2 = G.events.get("dg" + B1.id);
  ok(r.s === 200 && live().length === n && posts() === np && ev2.start.dateTime === D[3] + "T15:00:00" && ev2.end.dateTime === D[3] + "T17:00:00", "   перенос обновляет ТО ЖЕ событие (дата/время изменены, дубликата нет)");
  const sl = await slots(); ok(sl.includes(D[3] + "T15:00") && !sl.includes(D[1] + "T13:00"), "   старое время освобождено, новое занято");
  ok(tg("перенесена") === 1 && G.tg.find((t) => t.includes("перенесена")).includes(`Было: ${fmt(D[1])} 13:00`), "   Telegram: «Запись перенесена» (было/стало) — 1 раз");
  ok((await rec(B1.id)).gcal.status === "synced" && (await rec(B1.id)).date === D[3], "   запись в базе обновлена, синхронизация «synced»");
  // 8. отмена
  G.tg.length = 0; const dc = G.calls.filter((c) => c.startsWith("DELETE")).length;
  r = await del(B1.id, B1.token); const cr = await rec(B1.id);
  ok(r.s === 200 && G.events.get("dg" + B1.id).status === "cancelled" && live().length === n - 1, "8. отмена удаляет событие из Google Calendar");
  ok(cr && cr.status === "cancelled" && cr.cancelledAt && cr.name === "Айгерим" && cr.phone === "+77001234567" && cr.gcal.status === "removed", "   запись НЕ удалена из базы: статус «cancelled», дата отмены, данные клиента сохранены");
  ok(!(await slots()).includes(D[3] + "T15:00") && tg("Запись отменена") === 1, "   слот свободен, Telegram об отмене — 1 раз");
  await del(B1.id, B1.token); await Promise.all([del(B1.id, B1.token), del(B1.id, B1.token)]);
  ok(tg("Запись отменена") === 1 && G.calls.filter((c) => c.startsWith("DELETE")).length === dc + 1, "   повторные/параллельные отмены: ни второго уведомления, ни лишних обращений к Google");
  ok((await patch(B1.id, B1.token, { date: D[4], time: "13:00" })).s === 409, "   перенести отменённую запись нельзя (409)");
  ok((await post(B(D[1], "13:00"))).s === 200, "   освободившееся время снова можно забронировать");
  // 9. сбои Google
  G.tg.length = 0; G.fail = [{ status: 503 }, { status: 503 }]; r = await post(B(D[4], "10:30", { name: "Сбой1" })); let cr1 = await rec(r.o.id);
  ok(r.s === 200 && cr1.gcal.status === "synced" && G.events.has("dg" + r.o.id), "9. временный сбой Google (503 ×2): повторные попытки, событие создано");
  G.fail = [{ status: 403, reason: "rateLimitExceeded" }]; r = await post(B(D[4], "13:00", { name: "Сбой2" })); ok((await rec(r.o.id)).gcal.status === "synced", "   лимит запросов (403 rateLimitExceeded) считается временным и повторяется");
  G.fail = [{ status: 400 }]; const nb = live().length; r = await post(B(D[5], "10:30", { name: "Сбой3" })); const F = r.o, fr = await rec(F.id);
  ok(r.s === 200 && fr.gcal.status === "failed" && fr.gcal.attempts === 1 && /400/.test(fr.gcal.lastError) && live().length === nb && tg("Новая запись") === 3, "   постоянная ошибка (400): запись и Telegram работают, статус «failed», ошибка сохранена");
  ok(logs.some((l) => l.includes("[gcal]") && l.includes("400")), "   ошибка залогирована");
  const stx = (await adm("status", "GET")).o.stats; ok(stx.failed === 1 && stx.problems[0].id === F.id, "   админка видит запись с ошибкой");
  await adm("sync"); ok((await rec(F.id)).gcal.status === "synced" && live().length === nb + 1, "   кнопка «синхронизировать» повторяет неудачную запись");
  // 10. обновление токена
  const rf = G.refreshes; g.resetCache(); await post(B(D[5], "13:00", { name: "Токен1" })); ok(G.refreshes === rf + 1, "10. access-токен обновляется автоматически по refresh-токену (после перезапуска/истечения)");
  G.force401 = 1; const rf2 = G.refreshes; r = await post(B(D[5], "15:00", { name: "Токен2" })); ok((await rec(r.o.id)).gcal.status === "synced" && G.refreshes === rf2 + 1, "    ответ 401 -> токен обновлён и запрос повторён, событие создано один раз");
  // 11. событие удалили вручную в календаре
  const hand = await post(B(D[6], "10:30", { name: "Вручную" })); G.events.get("dg" + hand.o.id).status = "cancelled"; const nh = live().length;
  await patch(hand.o.id, hand.o.token, { date: D[6], time: "13:00" }); ok(G.events.get("dg" + hand.o.id).status === "confirmed" && live().length === nh + 1 && G.events.size === [...G.events.keys()].length, "11. событие, удалённое вручную из календаря, при переносе восстанавливается (без дубликата)");
  // 12. токен перестал действовать
  G.tg.length = 0; G.revokedRefresh = true; g.resetCache(); const ne = live().length;
  r = await post(B(D[7], "10:30", { name: "После отзыва" })); const E1 = r.o; r = await post(B(D[7], "13:00", { name: "После отзыва 2" })); const E2 = r.o;
  ok(r.s === 200 && (await rec(E1.id)).gcal.status === "pending" && live().length === ne, "12. доступ отозван: записи принимаются, статус «pending», сайт не ломается");
  ok((await adm("status", "GET")).o.connection.state === "reauth" && !(await raw(["HGET", "google", "oauth"])), "    статус «нужно переподключить», недействительный токен удалён");
  ok(tg("Google Календарю") === 1 && tg("Новая запись") === 2, "    маме приходит ровно одно предупреждение в Telegram");
  G.revokedRefresh = false; G.nextRT = "RT-SECRET-2"; const q3 = Object.fromEntries(new URL((await adm("connect")).o.url).searchParams);
  await call(act, { method: "GET", query: { action: "callback", code: "GOODCODE", state: q3.state }, headers: {} });
  ok((await adm("status", "GET")).o.connection.state === "connected", "    повторное подключение календаря работает");
  sy = (await adm("sync")).o; ok(sy.synced === 2 && live().length === ne + 2 && (await rec(E1.id)).gcal.status === "synced", "    после переподключения накопившиеся записи добавлены в календарь");
  // 13. cron и отключение
  ok((await call(act, { method: "GET", query: { action: "cron" }, headers: { authorization: "Bearer nope" } })).s === 401, "13. cron без секрета -> 401");
  ok((await call(act, { method: "GET", query: { action: "cron" }, headers: { authorization: "Bearer cron-secret" } })).s === 200, "    cron с CRON_SECRET выполняет повторную синхронизацию");
  const rv = G.revoked; await adm("disconnect"); r = await post(B(D[8], "10:30", { name: "Без календаря" }));
  ok(G.revoked === rv + 1 && (await adm("status", "GET")).o.connection.state === "not_connected" && (await rec(r.o.id)).gcal.status === "pending" && r.s === 200, "    отключение: доступ отозван в Google, токен удалён, запись по-прежнему принимается");
  // 14. прежняя система
  ok((await post(B(D[1], "13:00"))).s === 409 && (await post(B(D[1], "13:00", { phone: "1" }))).s === 400, "14. прежние проверки записи работают (занятый слот 409, неверные данные 400)");
  const sa = Res(); await slotsApi({ method: "GET" }, sa); ok(sa.o.booked.includes(D[1] + "T13:00") && !JSON.stringify(sa.o).includes("Айгерим"), "    /api/slots отдаёт занятые слоты без персональных данных");
  // 15. секреты
  const everything = logs.join("\n") + JSON.stringify(G.calls); ok(!/RT-SECRET|csecret|adm-secret|TGTOKEN/.test(logs.join("\n")), "15. токены и секреты не попадают в логи");
  const fe = ["public/index.html", "public/js/main.js", "public/css/modal.css"].map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("");
  ok(!/GOOGLE_|client_secret|refresh_token|TELEGRAM|api\.telegram|oauth2\.googleapis|googleapis\.com\/calendar|accounts\.google/i.test(fe), "    во frontend сайта нет ни Google-, ни Telegram-секретов, ни обращений к ним");
  console.log = cl; console.error = ce; console.log(`\nИтого: ${pass}/${total}`); process.exit(pass === total ? 0 : 1);
})().catch((e) => { console.log = cl; console.error(e); process.exit(2); });
