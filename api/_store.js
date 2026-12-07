// Хранилище: Upstash Redis (Vercel Marketplace) — в проде; локальный JSON-файл — для разработки.
const fs = require("fs"), path = require("path"), os = require("os");
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const FILE = process.env.DATA_FILE || path.join(process.env.VERCEL ? os.tmpdir() : path.join(process.cwd(), ".data"), "dameli.json");
const persistent = !!(URL_ && TOKEN);

async function redis(args) {
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: "Bearer " + TOKEN }, body: JSON.stringify(args) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { return {}; } };
const store = (d) => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(d)); };

// Команды Redis: INCR, EXPIRE, GET, HSETNX (атомарно занять слот), HSET, HGET, HDEL, HGETALL
async function cmd(a) {
  if (persistent) return redis(a);
  const [c, k, f, v] = a, d = load();
  if (c === "INCR" || c === "EXPIRE" || c === "GET") { // счётчики с временем жизни (ограничение частоты запросов), как в Redis
    const m = (d.__ctr = d.__ctr || {}); let e = m[k];
    if (c === "GET") return e && !(e.exp && e.exp < Date.now()) ? String(e.n) : null;
    if (c === "INCR") { if (!e || (e.exp && e.exp < Date.now())) e = m[k] = { n: 0, exp: 0 }; e.n++; store(d); return e.n; }
    if (e) { e.exp = Date.now() + (+f || 0) * 1000; store(d); } return e ? 1 : 0;
  }
  const h = (d[k] = d[k] || {});
  if (c === "HSETNX") { if (f in h) return 0; h[f] = v; store(d); return 1; }
  if (c === "HSET") { h[f] = v; store(d); return 1; }
  if (c === "HGET") return f in h ? h[f] : null;
  if (c === "HDEL") { const had = f in h; delete h[f]; store(d); return had ? 1 : 0; }
  if (c === "HGETALL") return Object.entries(h).flat();
  throw new Error("unsupported " + c);
}
module.exports = { cmd, persistent };
