// Синхронизация записей с Google Calendar (официальный Calendar API v3, OAuth 2.0).
// Права: только calendar.events (управление событиями). Токены хранятся на сервере в зашифрованном виде (AES-256-GCM).
// Идемпотентность: id события детерминирован ("dg" + id записи), поэтому повторная обработка не создаёт дубликатов.
const crypto = require("crypto");
const { cmd, persistent } = require("./_store");
const { DURATIONS, DEFAULT_DURATION_MIN, CALENDAR_TZ, SLOTS, OFF_DAYS, DAYS_AHEAD, TZ_OFFSET_H } = require("./_config");
const { almatyNow } = require("./_slots");
const { sendText } = require("./_notify");

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth", TOKEN_URL = "https://oauth2.googleapis.com/token";
const E = () => process.env;
const secret = () => E().GOOGLE_TOKEN_SECRET || E().ADMIN_KEY || "";
const configured = () => !!(E().GOOGLE_CLIENT_ID && E().GOOGLE_CLIENT_SECRET && secret());
const mk = (m, transient, code) => Object.assign(new Error(m), { transient: !!transient, code });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EID = (id) => "dg" + id;

// ---------- шифрование токенов и подпись state ----------
const key = () => crypto.createHash("sha256").update("dg-gcal|" + secret()).digest();
const b64 = (b) => Buffer.from(b).toString("base64url");
function enc(obj) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return ["v1", b64(iv), b64(c.getAuthTag()), b64(ct)].join(".");
}
function dec(s) {
  try {
    const [, iv, tag, ct] = String(s).split(".");
    const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url")); d.setAuthTag(Buffer.from(tag, "base64url"));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8"));
  } catch (e) { return null; }
}
const hmac = (s) => crypto.createHmac("sha256", key()).update(s).digest("base64url");
function signState() { const p = b64(JSON.stringify({ n: crypto.randomBytes(8).toString("hex"), exp: Date.now() + 10 * 60e3 })); return p + "." + hmac(p); }
function verifyState(s) {
  const [p, sig] = String(s || "").split(".");
  if (!p || !sig || sig.length !== hmac(p).length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(hmac(p)))) return false;
  try { return JSON.parse(Buffer.from(p, "base64url").toString()).exp > Date.now(); } catch (e) { return false; }
}

// ---------- OAuth ----------
function redirectUri(req) {
  const host = (req && req.headers && (req.headers["x-forwarded-host"] || req.headers.host)) || "localhost";
  const base = E().SITE_URL || ((/^localhost|^127\./.test(host) ? "http://" : "https://") + host);
  return base.replace(/\/$/, "") + "/api/google/callback";
}
function authUrl(req) {
  return AUTH_URL + "?" + new URLSearchParams({ client_id: E().GOOGLE_CLIENT_ID, redirect_uri: redirectUri(req), response_type: "code", scope: SCOPE,
    access_type: "offline", prompt: "consent", state: signState() });
}
async function tokenCall(params) {
  let r;
  try { r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: E().GOOGLE_CLIENT_ID, client_secret: E().GOOGLE_CLIENT_SECRET, ...params }), signal: AbortSignal.timeout(6000) }); }
  catch (e) { throw mk("token network " + e.name, true); }
  return { r, j: await r.json().catch(() => ({})) };
}
let cache = { at: null, exp: 0 };
const resetCache = () => { cache = { at: null, exp: 0 }; };

async function markReauth(why) {
  resetCache();
  await cmd(["HDEL", "google", "oauth"]); await cmd(["HSET", "google", "state", "reauth"]);
  console.error("[gcal] нужно переподключить календарь:", why);
  if (await cmd(["HSETNX", "google", "alerted", new Date().toISOString()])) // одно предупреждение на одно отключение
    await sendText("⚠️ DAMELI GAPPAR: доступ к Google Календарю перестал действовать. Новые записи не попадают в календарь. Откройте страницу /admin.html и нажмите «Переподключить Google Календарь».");
}
async function getAccess(force) {
  if (!force && cache.at && cache.exp > Date.now() + 60e3) return cache.at;
  const raw = await cmd(["HGET", "google", "oauth"]), o = raw && dec(raw);
  if (!o || !o.refresh_token) return null;
  const { r, j } = await tokenCall({ refresh_token: o.refresh_token, grant_type: "refresh_token" }); // автообновление access-токена
  if (r.ok && j.access_token) { cache = { at: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1e3 }; return cache.at; }
  if (j.error === "invalid_grant") { await markReauth("invalid_grant"); return null; }
  throw mk("token " + (j.error || r.status), r.status === 429 || r.status >= 500);
}
async function handleCallback(req, q) {
  if (q.error) return { error: String(q.error).slice(0, 40) };
  if (!verifyState(q.state)) return { error: "bad_state" };
  const { r, j } = await tokenCall({ code: String(q.code || ""), redirect_uri: redirectUri(req), grant_type: "authorization_code" });
  if (!r.ok || !j.refresh_token) return { error: j.error || "no_refresh_token" };
  await cmd(["HSET", "google", "oauth", enc({ refresh_token: j.refresh_token, connectedAt: new Date().toISOString() })]);
  await cmd(["HSET", "google", "state", "connected"]); await cmd(["HDEL", "google", "alerted"]);
  cache = { at: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1e3 };
  return { ok: true };
}
async function connection() {
  const [raw, st] = await Promise.all([cmd(["HGET", "google", "oauth"]), cmd(["HGET", "google", "state"])]);
  const o = raw && dec(raw);
  if (o && o.refresh_token && st !== "reauth") return { state: "connected", connectedAt: o.connectedAt };
  return { state: st === "reauth" ? "reauth" : "not_connected" };
}
async function disconnect() {
  const raw = await cmd(["HGET", "google", "oauth"]), o = raw && dec(raw);
  if (o && o.refresh_token) await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(o.refresh_token), { method: "POST", signal: AbortSignal.timeout(5000) }).catch(() => {});
  await cmd(["HDEL", "google", "oauth"]); await cmd(["HSET", "google", "state", "not_connected"]); await cmd(["HDEL", "google", "alerted"]); resetCache();
}

// ---------- Calendar API ----------
const calBase = () => "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(E().GOOGLE_CALENDAR_ID || "primary");
async function gcal(method, path, body, retried) {
  const at = await getAccess(retried);
  if (!at) throw mk("not_connected", false, "not_connected");
  let r;
  try { r = await fetch(calBase() + path, { method, headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(6000) }); }
  catch (e) { throw mk("network " + e.name, true); }
  if (r.status === 401 && !retried) { resetCache(); return gcal(method, path, body, true); }
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const reasons = (j) => (((j && j.error && j.error.errors) || []).map((x) => x.reason).join(","));
const httpErr = (r) => mk(`google ${r.status} ${(r.json && r.json.error && (r.json.error.message || r.json.error)) || ""}`.slice(0, 200),
  r.status === 429 || r.status >= 500 || (r.status === 403 && /rate|quota/i.test(reasons(r.json))));

function addMin(date, time, min) {
  const [y, m, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, h, mi + min)).toISOString().slice(0, 19);
}
const dur = (service) => DURATIONS[service] || DEFAULT_DURATION_MIN;
function eventBody(b) {
  return {
    summary: `DAMELI GAPPAR — ${b.name}` + (b.pay ? (b.pay.state === "paid" ? " · предоплата получена" : " · ждёт проверки оплаты") : ""),
    description: [`Имя клиента: ${b.name}`, `Номер телефона: ${b.phone}`, `Услуга: ${b.service}`, `Дата: ${b.date.split("-").reverse().join(".")}`, `Время: ${b.time}`,
      ...(b.pay ? [`Предоплата ${b.pay.amount} ₸: ${b.pay.state === "paid" ? "получена" : "ожидает проверки"}`] : []), ...(b.message ? [`Комментарий: ${b.message}`] : [])].join("\n"),
    start: { dateTime: `${b.date}T${b.time}:00`, timeZone: CALENDAR_TZ },
    end: { dateTime: addMin(b.date, b.time, dur(b.service)), timeZone: CALENDAR_TZ },
    status: "confirmed", // также «воскрешает» событие, если его случайно удалили вручную
    extendedProperties: { private: { dgBookingId: b.id } },
  };
}
async function withRetry(fn, deadline) {
  for (let n = 1; ; n++) {
    try { return await fn(); }
    catch (e) { if (!e.transient || n >= 3 || Date.now() + 400 > deadline) throw e; await sleep((+E().GCAL_RETRY_MS || 250) * n * n); }
  }
}
async function upsert(b, g, eid) {
  const body = eventBody(b);
  if (g.eventId) {
    const r = await gcal("PATCH", "/events/" + eid, body);
    if (r.status < 300) return;
    if (r.status !== 404 && r.status !== 410) throw httpErr(r);
  }
  const r = await gcal("POST", "/events", { id: eid, ...body });
  if (r.status < 300) return;
  if (r.status === 409) { const p = await gcal("PATCH", "/events/" + eid, body); if (p.status < 300) return; throw httpErr(p); } // событие уже есть — обновляем, не дублируем
  throw httpErr(r);
}
async function remove(eid) {
  const r = await gcal("DELETE", "/events/" + eid);
  if (r.status < 300 || r.status === 404 || r.status === 410) return; // уже удалено — тоже успех
  throw httpErr(r);
}
const snap = (b) => JSON.stringify([b.status, b.date, b.time, b.service, b.name, b.phone, b.message, b.pay && b.pay.state]);

// Приводит событие в календаре в соответствие с записью (создать / обновить / удалить). Безопасно вызывать сколько угодно раз.
async function reconcile(id, opts = {}) {
  if (!configured()) { console.error("[gcal] пропущено: не заданы GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / ADMIN_KEY"); return { status: "skipped" }; }
  if (process.env.VERCEL && !persistent) console.error("[gcal] не подключена база Upstash Redis — токены календаря не сохраняются");
  const deadline = opts.deadline || Date.now() + 7000;
  let last = { status: "skipped" };
  for (let pass = 0; pass < 2; pass++) {
    const raw = await cmd(["HGET", "bookings", String(id)]); if (!raw) return { status: "missing" };
    const b = JSON.parse(raw); if (b.status === "hold" || b.status === "expired") return { status: "skipped" }; // ещё не оплачено / не оплачено вовремя: в календаре события нет
    const g = b.gcal || {}, eid = EID(b.id), cancelled = b.status === "cancelled", sig = snap(b);
    let out;
    try {
      await withRetry(() => (cancelled ? remove(eid) : upsert(b, g, eid)), deadline);
      out = { status: cancelled ? "removed" : "synced", eventId: cancelled ? g.eventId || null : eid, lastError: null, attempts: 0 };
    } catch (e) {
      const nc = e.code === "not_connected";
      if (!nc) console.error("[gcal]", b.id, e.message);
      out = { status: nc ? "pending" : "failed", eventId: g.eventId || null, lastError: nc ? "calendar_not_connected" : e.message, attempts: (g.attempts || 0) + (nc ? 0 : 1) };
    }
    out.updatedAt = new Date().toISOString();
    out.syncedAt = out.status === "synced" || out.status === "removed" ? out.updatedAt : g.syncedAt || null;
    const rawN = await cmd(["HGET", "bookings", String(id)]); if (!rawN) return out;
    const nb = JSON.parse(rawN); nb.gcal = out; await cmd(["HSET", "bookings", nb.id, JSON.stringify(nb)]);
    last = out;
    if (snap(nb) === sig || (out.status !== "synced" && out.status !== "removed")) break; // запись изменилась во время синхронизации — повторяем
  }
  return last;
}
const gsync = async (id) => { try { return await reconcile(id); } catch (e) { console.error("[gcal] sync error:", e.message); return { status: "error" }; } };

async function allBookings() {
  const flat = (await cmd(["HGETALL", "bookings"])) || [], out = [];
  for (let i = 1; i < flat.length; i += 2) { try { out.push(JSON.parse(flat[i])); } catch (e) {} }
  return out;
}
const isFuture = (b) => b.date + "T" + b.time >= almatyNow().toISOString().slice(0, 16);
// Разовая (и повторяемая без вреда) синхронизация: будущие активные записи, которых нет в календаре, + недоудалённые отменённые.
async function reconcileAll(opts = {}) {
  const deadline = Date.now() + (opts.budgetMs || 8500), res = { processed: 0, synced: 0, removed: 0, failed: 0, pending: 0, remaining: 0 };
  const todo = (await allBookings()).filter((b) => b.status !== "hold" && b.status !== "expired").filter((b) => (b.status === "cancelled" ? b.gcal && b.gcal.status !== "removed" : isFuture(b) && !(b.gcal && b.gcal.status === "synced")));
  for (const b of todo) {
    if (Date.now() > deadline - 1500) { res.remaining++; continue; }
    const r = await reconcile(b.id, { deadline }); res.processed++;
    if (res[r.status] !== undefined) res[r.status]++;
  }
  return res;
}
async function stats() {
  const all = await allBookings(), up = all.filter((b) => b.status !== "cancelled" && b.status !== "hold" && b.status !== "expired" && isFuture(b));
  const c = (s) => up.filter((b) => (b.gcal ? b.gcal.status : "pending") === s).length;
  return { upcoming: up.length, synced: c("synced"), pending: c("pending"), failed: c("failed"), cancelled: all.filter((b) => b.status === "cancelled").length,
    problems: all.filter((b) => b.gcal && b.gcal.status === "failed").slice(0, 20).map((b) => ({ id: b.id, name: b.name, date: b.date, time: b.time, error: b.gcal.lastError, attempts: b.gcal.attempts })) };
}
// ---------- Занятое время из самого календаря (записи, добавленные вручную / с iPhone) ----------
// Любое событие Google Календаря, пересекающее окно процедуры (начало слота + DEFAULT_DURATION_MIN), закрывает этот слот на сайте.
// События самого сайта (dgBookingId) пропускаются: их слоты уже учтены в базе. Событие «Свободно», отменённые и событие на весь день не блокируют.
// При любой ошибке Google возвращается последний удачный результат или пустой список: сайт не должен «падать» из-за календаря.
let busyCache = { at: 0, list: [] };
const localStr = (iso) => new Date(new Date(iso).getTime() + TZ_OFFSET_H * 36e5).toISOString().slice(0, 16);
async function externalBusy(maxAgeMs) {
  if (!configured()) return [];
  if (Date.now() - busyCache.at < (maxAgeMs == null ? 45e3 : maxAgeMs)) return busyCache.list;
  try {
    const now = Date.now(), from = new Date(now - 864e5).toISOString(), to = new Date(now + (DAYS_AHEAD + 2) * 864e5).toISOString();
    const out = new Set(); let pageToken = "";
    for (let page = 0; page < 5; page++) {
      const q = new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: "true", orderBy: "startTime", maxResults: "2500", showDeleted: "false",
        fields: "nextPageToken,items(status,transparency,start,end,extendedProperties/private/dgBookingId)" });
      if (pageToken) q.set("pageToken", pageToken);
      const r = await gcal("GET", "/events?" + q.toString());
      if (r.status >= 300) throw httpErr(r);
      for (const ev of r.json.items || []) {
        if (ev.status === "cancelled" || ev.transparency === "transparent") continue;
        if (ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.dgBookingId) continue;
        if (!ev.start || !ev.start.dateTime || !ev.end || !ev.end.dateTime) continue;
        const es = localStr(ev.start.dateTime), ee = localStr(ev.end.dateTime);
        for (let d = new Date(es.slice(0, 10) + "T00:00:00Z"); d.toISOString().slice(0, 10) <= ee.slice(0, 10); d = new Date(d.getTime() + 864e5)) {
          const ds = d.toISOString().slice(0, 10);
          if (OFF_DAYS.includes(d.getUTCDay())) continue;
          for (const t of SLOTS) {
            const ss = ds + "T" + t, se = addMin(ds, t, DEFAULT_DURATION_MIN).slice(0, 16);
            if (es < se && ee > ss) out.add(ss);
          }
        }
      }
      pageToken = r.json.nextPageToken || ""; if (!pageToken) break;
    }
    busyCache = { at: Date.now(), list: [...out] };
  } catch (e) {
    console.error("[gcal] busy:", e.message);
    busyCache = { at: Date.now() - 30e3, list: busyCache.list }; // повторная попытка через ~15 с, пока отдаём прошлый результат
  }
  return busyCache.list;
}

// События календаря, созданные не сайтом (например, перенесённые из iPhone): для панели мастера, только чтение.
let evCache = { at: 0, list: [] };
async function externalEvents() {
  if (!configured()) return [];
  if (Date.now() - evCache.at < 30e3) return evCache.list;
  try {
    const now = Date.now(), out = []; let pageToken = "";
    for (let page = 0; page < 5; page++) {
      const q = new URLSearchParams({ timeMin: new Date(now - 30 * 864e5).toISOString(), timeMax: new Date(now + (DAYS_AHEAD + 2) * 864e5).toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "2500", showDeleted: "false",
        fields: "nextPageToken,items(id,summary,status,transparency,start,end,extendedProperties/private/dgBookingId)" });
      if (pageToken) q.set("pageToken", pageToken);
      const r = await gcal("GET", "/events?" + q.toString());
      if (r.status >= 300) throw httpErr(r);
      for (const ev of r.json.items || []) {
        if (ev.status === "cancelled" || ev.transparency === "transparent") continue;
        if (ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.dgBookingId) continue;
        if (!ev.start || !ev.start.dateTime || !ev.end || !ev.end.dateTime) continue;
        const es = localStr(ev.start.dateTime), ee = localStr(ev.end.dateTime);
        out.push({ id: "g:" + String(ev.id || es), title: String(ev.summary || "Без названия").slice(0, 120), date: es.slice(0, 10), time: es.slice(11, 16), endTime: ee.slice(11, 16), endDate: ee.slice(0, 10) });
      }
      pageToken = r.json.nextPageToken || ""; if (!pageToken) break;
    }
    evCache = { at: Date.now(), list: out };
  } catch (e) { console.error("[gcal] events:", e.message); evCache = { at: Date.now() - 20e3, list: evCache.list }; }
  return evCache.list;
}
async function test() { const r = await gcal("GET", "/events?maxResults=1"); if (r.status < 300) return { ok: true }; throw httpErr(r); }

module.exports = { configured, authUrl, handleCallback, connection, disconnect, redirectUri, reconcile, gsync, reconcileAll, stats, test, externalBusy, externalEvents, resetCache, eventBody, EID, dec, enc };
