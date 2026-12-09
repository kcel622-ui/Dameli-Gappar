// Предоплата Kaspi: общие помощники.
// Состояния записи с предоплатой (поле pay.state):
//   hold    — клиент выбрал время и идёт платить: слот закреплён на PREPAY.holdMin минут, записи «для мастера» ещё нет
//   review  — клиент нажал «Я оплатил»: запись активна, ждёт проверки оплаты владельцем
//   paid    — владелец подтвердил поступление денег
// Статус самой записи: hold → active (или expired, если не оплатили вовремя, или cancelled).
const { cmd } = require("./_store");
const { PREPAY } = require("./_config");
const isPrepay = (service) => service === PREPAY.service;
const holdOf = () => ({ amount: PREPAY.amount, state: "hold", until: new Date(Date.now() + PREPAY.holdMin * 60000).toISOString() });
const live = (b) => b.status !== "cancelled" && b.status !== "expired" && b.status !== "hold"; // «настоящие» записи (видны мастеру, попадают в календарь)
// Освобождает слоты просроченных закреплений. Вызывается при каждой загрузке занятых слотов и при создании записи.
async function purgeHolds() {
  const flat = (await cmd(["HGETALL", "bookings"])) || [];
  const now = Date.now();
  for (let i = 1; i < flat.length; i += 2) {
    let b; try { b = JSON.parse(flat[i]); } catch (e) { continue; }
    if (b.status !== "hold" || !b.pay || Date.parse(b.pay.until) + 30000 > now) continue; // 30 с запаса на «Я оплатил» в последний момент
    const raw = await cmd(["HGET", "bookings", b.id]), fresh = raw && JSON.parse(raw); // перечитываем: за это время клиент мог нажать «Я оплатил»
    if (!fresh || fresh.status !== "hold") continue;
    fresh.status = "expired"; fresh.expiredAt = new Date().toISOString();
    await cmd(["HSET", "bookings", fresh.id, JSON.stringify(fresh)]);
    if ((await cmd(["HGET", "slots", fresh.date + "T" + fresh.time])) === fresh.id) await cmd(["HDEL", "slots", fresh.date + "T" + fresh.time]);
  }
}
module.exports = { PREPAY, isPrepay, holdOf, live, purgeHolds };
