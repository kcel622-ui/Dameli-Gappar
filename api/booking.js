// POST   /api/booking            — создать запись (или отправить вопрос)
// PATCH  /api/booking?id=&token= — перенести запись {date,time}
// DELETE /api/booking?id=&token= — отменить запись (запись остаётся в базе со статусом «cancelled» — история сохраняется)
// После сохранения: Telegram-уведомление (_notify.js) и синхронизация с Google Calendar (_google.js), каждое — один раз.
const crypto = require("crypto");
const { cmd } = require("./_store");
const { notify } = require("./_notify");
const { gsync, externalBusy } = require("./_google");
const busyInCalendar = async (d, t) => (await externalBusy(15e3)).includes(d + "T" + t);
const { slotValid } = require("./_slots");
const { clientId, hit, clean, cleanMultiline } = require("./_guard");
const { SERVICES, MAX_ACTIVE_PER_PHONE } = require("./_config");
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const body = (req) => { try { return typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}; } catch (e) { return {}; } };
const save = (b) => cmd(["HSET", "bookings", b.id, JSON.stringify(b)]);
const freeSlot = async (slot, id) => { if ((await cmd(["HGET", "slots", slot])) === id) await cmd(["HDEL", "slots", slot]); }; // освобождаем только свой слот

async function load(req) {
  const { id, token } = req.query || {};
  if (await hit("tok:" + clientId(req), 20, 600)) return null; // подбор id/токена: не больше 20 попыток за 10 минут с одного адреса
  const raw = id && (await cmd(["HGET", "bookings", String(id)]));
  const b = raw && JSON.parse(raw);
  return b && token && same(b.token, token) ? { b, raw } : null;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    // ---------- Отмена ----------
    if (req.method === "DELETE") {
      const f = await load(req); if (!f) return res.status(403).json({ ok: false, error: "forbidden" });
      const { b, raw } = f;
      if (b.status === "cancelled") return res.status(200).json({ ok: true, already: true });
      // Атомарная блокировка защищает от повторных уведомлений. Если прежний процесс
      // аварийно завершился, старую блокировку можно безопасно восстановить через 30 секунд.
      const lockKey = b.id;
      let claimed = await cmd(["HSETNX", "cancelled", lockKey, new Date().toISOString()]);
      if (!claimed) {
        const lockAt = await cmd(["HGET", "cancelled", lockKey]);
        const lockTime = Date.parse(lockAt || "");
        if (Number.isFinite(lockTime) && Date.now() - lockTime > 30000) {
          await cmd(["HDEL", "cancelled", lockKey]);
          claimed = await cmd(["HSETNX", "cancelled", lockKey, new Date().toISOString()]);
        }
        if (!claimed) {
          // Параллельный запрос ждёт завершения первого, а не сообщает ложный успех.
          for (let wait = 0; wait < 6; wait++) {
            await new Promise((resolve) => setTimeout(resolve, 50));
            const latest = await cmd(["HGET", "bookings", b.id]);
            if (latest && JSON.parse(latest).status === "cancelled") return res.status(200).json({ ok: true, already: true });
          }
          return res.status(503).json({ ok: false, error: "cancellation_in_progress" });
        }
      }
      const unclaim = () => cmd(["HDEL", "cancelled", lockKey]).catch(() => {});
      b.status = "cancelled"; b.cancelledAt = new Date().toISOString();
      try { await save(b); } catch (e) { await unclaim(); throw e; }
      try { await freeSlot(b.date + "T" + b.time, b.id); }
      catch (e) { await cmd(["HSET", "bookings", b.id, raw]).catch(() => {}); await unclaim(); throw e; } // не освободился слот — откатываем, можно повторить
      console.log("[cancel]", b.id, b.date, b.time);
      const [sent] = await Promise.all([notify("cancelled", b), gsync(b.id)]);
      return res.status(200).json({ ok: true, notified: sent === true });
    }

    // ---------- Перенос ----------
    if (req.method === "PATCH") {
      const f = await load(req); if (!f) return res.status(403).json({ ok: false, error: "forbidden" });
      const { b, raw } = f, p = body(req), nd = clip(p.date, 10), nt = clip(p.time, 5);
      if (b.status === "cancelled") return res.status(409).json({ ok: false, error: "cancelled" });
      if (!slotValid(nd, nt)) return res.status(400).json({ ok: false, error: "bad_slot" });
      if (nd === b.date && nt === b.time) return res.status(200).json({ ok: true, unchanged: true });
      if (await busyInCalendar(nd, nt)) return res.status(409).json({ ok: false, error: "taken" });
      const oldSlot = b.date + "T" + b.time, newSlot = nd + "T" + nt, prev = { date: b.date, time: b.time };
      if (!(await cmd(["HSETNX", "slots", newSlot, b.id]))) return res.status(409).json({ ok: false, error: "taken" });
      b.date = nd; b.time = nt; b.movedAt = new Date().toISOString(); b.moves = (b.moves || 0) + 1;
      try { await save(b); } catch (e) { await cmd(["HDEL", "slots", newSlot]).catch(() => {}); throw e; }
      try { await freeSlot(oldSlot, b.id); }
      catch (e) { await cmd(["HSET", "bookings", b.id, raw]).catch(() => {}); await cmd(["HDEL", "slots", newSlot]).catch(() => {}); throw e; }
      console.log("[move]", b.id, oldSlot, "->", newSlot);
      const [sent] = await Promise.all([notify("rescheduled", { ...b, prev }), gsync(b.id)]); // то же событие Google обновляется, дубликат не создаётся
      return res.status(200).json({ ok: true, date: b.date, time: b.time, notified: sent === true });
    }

    if (req.method !== "POST") { res.setHeader("Allow", "POST, PATCH, DELETE"); return res.status(405).json({ ok: false, error: "method_not_allowed" }); }

    // ---------- Новая запись / вопрос ----------
    const b = body(req), ip = clientId(req);
    if (clean(b.website, 50)) return res.status(200).json({ ok: true, id: "", token: "" }); // «ловушка» для роботов: скрытое поле заполняют только боты
    if (await hit("book:h:" + ip, 8, 3600) || await hit("book:d:" + ip, 25, 86400)) return res.status(429).json({ ok: false, error: "too_many" });
    const rec = { type: b.type === "question" ? "question" : "booking", name: clean(b.name, 100), phone: clip(b.phone, 20).replace(/[^\d+]/g, ""),
      service: clip(b.service, 120), date: clip(b.date, 10), time: clip(b.time, 5), message: cleanMultiline(b.message, 1000) };
    const digits = rec.phone.replace(/\D/g, "");
    if (rec.name.length < 2 || digits.length < 11 || digits.length > 15) return res.status(400).json({ ok: false, error: "invalid" });

    if (rec.type === "question") {
      if (!rec.message) return res.status(400).json({ ok: false, error: "invalid" });
      const sent = await notify("question", rec);
      return res.status(200).json({ ok: true, notified: sent === true });
    }
    if (!slotValid(rec.date, rec.time)) return res.status(400).json({ ok: false, error: "bad_slot" });
    if (!SERVICES.includes(rec.service)) return res.status(400).json({ ok: false, error: "invalid" });
    { // не больше MAX_ACTIVE_PER_PHONE будущих активных записей на один номер (защита от «забивания» всех окон)
      const flat = (await cmd(["HGETALL", "bookings"])) || [], today = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
      let n = 0; for (let i = 1; i < flat.length; i += 2) { try { const x = JSON.parse(flat[i]); if (x.status !== "cancelled" && x.date >= today && String(x.phone).replace(/\D/g, "") === digits) n++; } catch (e) {} }
      if (n >= MAX_ACTIVE_PER_PHONE && process.env.NODE_ENV !== "test") return res.status(429).json({ ok: false, error: "too_many_active" });
    }

    if (await busyInCalendar(rec.date, rec.time)) return res.status(409).json({ ok: false, error: "taken" }); // время занято в Google Календаре
    rec.id = crypto.randomBytes(6).toString("hex"); rec.token = crypto.randomBytes(16).toString("hex");
    rec.status = "active"; rec.createdAt = new Date().toISOString(); rec.gcal = { status: "pending" };
    const slot = rec.date + "T" + rec.time;
    if (!(await cmd(["HSETNX", "slots", slot, rec.id]))) return res.status(409).json({ ok: false, error: "taken" }); // слот занят — ни уведомления, ни события
    try { await save(rec); } catch (e) { await cmd(["HDEL", "slots", slot]).catch(() => {}); throw e; }
    console.log("[booking]", rec.id, rec.date, rec.time);
    const [sent] = await Promise.all([notify("booked", rec), gsync(rec.id)]); // запись уже сохранена; сбой Telegram/Google её не отменяет
    return res.status(200).json({ ok: true, id: rec.id, token: rec.token, notified: sent === true });
  } catch (e) { console.error("[api/booking]", e.message); return res.status(500).json({ ok: false, error: "server" }); }
};
