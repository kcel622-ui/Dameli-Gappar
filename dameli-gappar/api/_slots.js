// Общая проверка допустимости даты/времени записи (используется при создании и переносе).
const { SLOTS, OFF_DAYS, DAYS_AHEAD, TZ_OFFSET_H } = require("./_config");
const almatyNow = () => new Date(Date.now() + TZ_OFFSET_H * 36e5);
function slotValid(date, time) {
  date = String(date || ""); time = String(time || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !SLOTS.includes(time)) return false;
  const now = almatyNow(), today = now.toISOString().slice(0, 10);
  const last = new Date(now.getTime() + DAYS_AHEAD * 864e5).toISOString().slice(0, 10);
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const dt = new Date(date + "T00:00:00Z");
  if (isNaN(dt) || dt.toISOString().slice(0, 10) !== date || OFF_DAYS.includes(dt.getUTCDay())) return false;
  if (date < today || date > last) return false;
  return !(date === today && mins(time) <= now.getUTCHours() * 60 + now.getUTCMinutes());
}
module.exports = { slotValid, almatyNow };
