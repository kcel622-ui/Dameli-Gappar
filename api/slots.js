// GET /api/slots — список занятых слотов ["2026-12-12T10:00", ...] (без персональных данных)
const { cmd } = require("./_store");
const { externalBusy } = require("./_google");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const flat = await cmd(["HGETALL", "slots"]);
    const booked = [];
    for (let i = 0; i < (flat || []).length; i += 2) booked.push(flat[i]);
    for (const k of await externalBusy()) if (!booked.includes(k)) booked.push(k); // занято в Google Календаре
    res.status(200).json({ booked });
  } catch (e) { console.error(e); res.status(500).json({ booked: [] }); }
};
