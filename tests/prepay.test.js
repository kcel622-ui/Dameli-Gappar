process.env.NODE_ENV = "test";
// Запуск: npm test — предоплата 5 000 ₸ через Kaspi Pay: запись на LED, подтверждение владельцем, защита, отмена, истечение закрепления времени.
const fs = require("fs"), path = require("path"), os = require("os"), ROOT = path.join(__dirname, "..");
const DF = path.join(os.tmpdir(), "dg_prepay_test.json"); process.env.DATA_FILE = DF; fs.rmSync(DF, { force: true });
Object.assign(process.env, { ADMIN_KEY: "correct-horse-battery-staple-1234", TELEGRAM_BOT_TOKEN: "1:TOK", TELEGRAM_CHAT_ID: "42" }); delete process.env.GOOGLE_CLIENT_ID;
const tg = []; global.fetch = async (u, o) => { if (String(u).includes("api.telegram.org")) { tg.push(JSON.parse(o.body).text); return { ok: true, status: 200, json: async () => ({ ok: true }) }; } throw new Error("network blocked in test"); };
const cl = console.log; console.log = () => {}; console.error = () => {};
const booking = require(ROOT + "/api/booking.js"), admin = require(ROOT + "/api/admin.js"), slots = require(ROOT + "/api/slots.js"), store = require(ROOT + "/api/_store.js");
const cfg = require(ROOT + "/api/_config.js"), LED = cfg.PREPAY.service;
const R = () => ({ s: 0, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.s = c; return this; }, json(o) { this.o = o; } });
const call = async (h, req) => { const r = R(); await h({ headers: {}, query: {}, ...req }, r); return r; };
const nextWd = (n) => { const d = new Date(Date.now() + 5 * 36e5 + 864e5); let k = 0; for (;;) { const w = d.getUTCDay(); if (w > 0 && w < 6) { if (k === n) return d.toISOString().slice(0, 10); k++; } d.setUTCDate(d.getUTCDate() + 1); } };
let ipN = 0; const fresh = () => ({ "x-real-ip": "10.0.0." + ++ipN }); // у каждого запроса свой адрес, чтобы не упираться в ограничение частоты
const book = (x) => call(booking, { method: "POST", headers: fresh(), body: { type: "booking", name: "Айгерим", phone: "+7700123" + String(1000 + ++ipN), service: LED, message: "", ...x } });
const paid = (id, token, h) => call(booking, { method: "POST", headers: h || fresh(), query: { action: "paid", id, token } });
const cancel = (id, token) => call(booking, { method: "DELETE", headers: fresh(), query: { id, token } });
const stored = async (id) => JSON.parse(await store.cmd(["HGET", "bookings", id]));
const adm = (action, body, cookie, csrf = true, method = "POST") => call(admin, { method, query: { action }, body, headers: { ...(cookie ? { cookie } : {}), ...(csrf ? { "x-requested-with": "dg" } : {}) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, total = 0; const ok = (c, m) => { total++; if (c) pass++; cl(c ? "PASS" : "FAIL", m); };
const D0 = nextWd(0), D1 = nextWd(1), D2 = nextWd(2), D3 = nextWd(3);

(async () => {
  // ---- вход владельца ----
  let r = await adm("login", { key: process.env.ADMIN_KEY }); const cookie = String(r.h["Set-Cookie"]).split(";")[0];

  // ---- 1. запись на LED: время закрепляется, мастеру пока ничего не уходит ----
  r = await book({ date: D0, time: "10:30" }); const A = r.o;
  ok(r.s === 200 && A.id && A.token && A.prepay && A.prepay.amount === 5000 && A.prepay.url === "https://pay.kaspi.kz/pay/bb9rkmds", "1. LED: ответ содержит предоплату 5 000 ₸ и ссылку Kaspi");
  ok(tg.length === 0, "2. до «Я оплатил» уведомление мастеру не уходит");
  let b = await stored(A.id);
  ok(b.status === "hold" && b.pay.state === "hold" && b.pay.amount === 5000, "3. запись пока «закреплена», не активна");
  r = await call(slots, { method: "GET" });
  ok(r.o.booked.includes(D0 + "T10:30"), "4. закреплённое время сразу закрыто на сайте");
  r = await book({ date: D0, time: "10:30", phone: "+77009998877", name: "Другая" });
  ok(r.s === 409 && r.o.error === "taken", "5. то же время другому клиенту недоступно (нет двойной записи)");
  r = await adm("list", null, cookie, false, "GET");
  ok(r.s === 200 && !r.o.items.some((x) => x.id === A.id), "6. в панели закреплённая (неоплаченная) запись не показывается");

  // ---- подделка со стороны браузера ----
  r = await book({ date: D0, time: "13:00", status: "active", pay: { state: "paid", amount: 1 }, paid: true, prepay: false }); const F = r.o; b = await stored(F.id);
  ok(r.s === 200 && b.status === "hold" && b.pay.state === "hold" && b.pay.amount === 5000, "7. статус и сумма оплаты из браузера игнорируются");
  r = await cancel(F.id, F.token); b = await stored(F.id);
  ok(r.s === 200 && b.status === "cancelled" && tg.length === 0 && !(await store.cmd(["HGET", "slots", D0 + "T13:00"])), "8. отказ до оплаты: время освобождено, мастеру уведомления нет");

  // ---- 2. «Я оплатил» ----
  r = await paid(A.id, "wrong-token"); ok(r.s === 403, "9. «Я оплатил» с чужим токеном отклоняется");
  r = await paid(A.id, ""); ok(r.s === 403, "10. «Я оплатил» без токена отклоняется");
  r = await paid(A.id, A.token);
  ok(r.s === 200 && tg.length === 1, "11. «Я оплатил»: ровно одно уведомление мастеру");
  const t1 = tg[0] || "";
  ok(t1.startsWith("Новая запись на ЛЕД.") && t1.includes("Клиент: Айгерим") && t1.includes("Телефон: +7 700 123") && t1.includes("Дата: " + D0.split("-").reverse().join(".")) && t1.includes("Время: 10:30") && t1.includes("Предоплата: 5 000 ₸") && t1.includes("Статус: Ожидает проверки"), "12. текст уведомления по заданному образцу");
  b = await stored(A.id); ok(b.status === "active" && b.pay.state === "review" && !b.pay.paidAt, "13. статус «Ожидает проверки оплаты», оплата НЕ считается подтверждённой");
  r = await paid(A.id, A.token); ok(r.s === 200 && r.o.already && tg.length === 1, "14. повторное «Я оплатил» уведомление не дублирует");
  r = await adm("list", null, cookie, false, "GET"); const it = r.o.items.find((x) => x.id === A.id);
  ok(it && it.pay.state === "review" && it.pay.amount === 5000 && !("token" in it), "15. в панели: ожидает проверки; токен клиента не отдаётся");

  // ---- 3. подтверждение: только владелец ----
  r = await adm("confirmpay", { id: A.id }, null); ok(r.s === 401, "16. посетитель без входа подтвердить оплату не может");
  r = await call(admin, { method: "POST", query: { action: "confirmpay" }, body: { id: A.id }, headers: { "x-requested-with": "dg", "x-admin-key": process.env.ADMIN_KEY } }); ok(r.s === 401, "17. заголовок с ключом без cookie-сессии не подходит");
  r = await adm("confirmpay", { id: A.id }, cookie.replace(/.$/, (c) => (c === "0" ? "1" : "0"))); ok(r.s === 401, "18. подделанная cookie отвергается");
  r = await adm("confirmpay", { id: A.id }, cookie, false); ok(r.s === 400, "19. без защитного заголовка (CSRF) запрос отклоняется");
  r = await call(booking, { method: "POST", headers: { ...fresh(), "x-requested-with": "dg", cookie }, query: { action: "confirmpay", id: A.id, token: A.token } });
  b = await stored(A.id); ok(b.pay.state === "review", "20. клиентский API подтвердить оплату не умеет");
  r = await adm("confirmpay", { id: "nope" }, cookie); ok(r.s === 404, "21. несуществующая запись: 404");
  const [c1, c2] = await Promise.all([adm("confirmpay", { id: A.id }, cookie), adm("confirmpay", { id: A.id }, cookie)]);
  b = await stored(A.id);
  ok(c1.s === 200 && c2.s === 200 && b.pay.state === "paid" && b.pay.paidAt, "22. владелец подтвердил: «Оплачено / Запись подтверждена»");
  const paidMsgs = tg.filter((t) => t.startsWith("Предоплата получена!"));
  ok(paidMsgs.length === 1 && paidMsgs[0].includes("Клиент: Айгерим") && paidMsgs[0].includes("Сумма: 5 000 ₸") && paidMsgs[0].includes("Запись подтверждена"), "23. отдельное уведомление «Предоплата получена!», одно даже при двойном нажатии");

  // ---- 4. остальные услуги — без изменений ----
  const n0 = tg.length; r = await book({ service: "Чужое снятие ресниц", date: D1, time: "10:30" }); b = await stored(r.o.id);
  ok(r.s === 200 && !r.o.prepay && b.status === "active" && !b.pay && tg.length === n0 + 1 && tg[n0].includes("Новая запись") && !tg[n0].includes("ЛЕД"), "24. другие услуги: без предоплаты, обычное уведомление как раньше");
  r = await book({ service: "Консультация", date: D1, time: "13:00" }); ok(r.s === 200 && !r.o.prepay, "25. консультация без предоплаты");
  r = await book({ service: "Неизвестная", date: D1, time: "15:00" }); ok(r.s === 400, "26. неизвестная услуга отклоняется");

  // ---- 5. отмена ----
  const n1 = tg.length; r = await cancel(A.id, A.token); b = await stored(A.id);
  ok(r.s === 200 && b.status === "cancelled" && !(await store.cmd(["HGET", "slots", D0 + "T10:30"])), "27. отмена оплаченной записи: статус «отменена», время освобождено");
  ok(tg.length === n1 + 1 && tg[n1].includes("Запись отменена") && tg[n1].includes("предоплата"), "28. мастеру приходит отмена с напоминанием про предоплату");
  r = await adm("confirmpay", { id: A.id }, cookie); ok(r.s === 409, "29. отменённую запись подтвердить нельзя");
  r = await paid(A.id, A.token); ok(r.s === 409, "30. «Я оплатил» по отменённой записи отклоняется");
  r = await book({ date: D0, time: "10:30", phone: "+77005554433" }); ok(r.s === 200, "31. освободившееся время снова можно занять");

  // ---- 6. перенос и неоплаченные ----
  r = await book({ date: D2, time: "10:30" }); const H = r.o;
  r = await call(booking, { method: "PATCH", headers: fresh(), query: { id: H.id, token: H.token }, body: { date: D2, time: "13:00" } }); ok(r.s === 409 && r.o.error === "not_confirmed", "32. перенос неоплаченной записи запрещён");
  r = await adm("confirmpay", { id: H.id }, cookie); ok(r.s === 409, "33. подтвердить оплату, о которой клиент не сообщал, нельзя");

  // ---- 7. истечение закрепления ----
  b = await stored(H.id); b.pay.until = new Date(Date.now() - 120000).toISOString(); await store.cmd(["HSET", "bookings", H.id, JSON.stringify(b)]);
  r = await call(slots, { method: "GET" }); b = await stored(H.id);
  ok(b.status === "expired" && !r.o.booked.includes(D2 + "T10:30"), "34. не оплатили вовремя: время автоматически освобождается");
  r = await adm("list", null, cookie, false, "GET"); ok(!r.o.items.some((x) => x.id === H.id), "35. просроченное закрепление в панели не видно");
  r = await paid(H.id, H.token); b = await stored(H.id);
  ok(r.s === 200 && b.status === "active" && b.pay.state === "review" && (await store.cmd(["HGET", "slots", D2 + "T10:30"])) === H.id, "36. «Я оплатил» после истечения, пока время свободно: запись сохраняется");
  r = await book({ date: D3, time: "10:30", phone: "+77001112233" }); const E = r.o;
  b = await stored(E.id); b.pay.until = new Date(Date.now() - 120000).toISOString(); await store.cmd(["HSET", "bookings", E.id, JSON.stringify(b)]);
  await call(slots, { method: "GET" });
  r = await book({ date: D3, time: "10:30", phone: "+77003334455", service: "Консультация" }); ok(r.s === 200, "37. просроченное время заняли другие");
  const n2 = tg.length; r = await paid(E.id, E.token);
  ok(r.s === 409 && r.o.error === "taken" && tg.length === n2, "38. «Я оплатил» на занятое время: отказ, чужую запись не затираем, мастеру ложного уведомления нет");
  r = await paid(E.id, E.token); ok(r.s === 409, "39. повтор после отказа ведёт себя так же (блокировка не залипает)");

  cl("\nИтого: " + pass + "/" + total); process.exit(pass === total ? 0 : 1);
})().catch((e) => { cl("ОШИБКА ТЕСТА", e); process.exit(1); });
