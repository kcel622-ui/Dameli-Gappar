// Запуск: npm test — портфолио: без хранилища, и режим «только показ» с основного сайта (GALLERY_SOURCE_URL)
const path = require("path"), ROOT = path.join(__dirname, "..");
delete process.env.CLOUDINARY_CLOUD_NAME; delete process.env.CLOUDINARY_API_KEY; delete process.env.CLOUDINARY_API_SECRET; delete process.env.GALLERY_SOURCE_URL;
const ce = console.error, cl = console.log; console.error = () => {}; console.log = () => {};
const gallery = require(ROOT + "/api/gallery.js");
const R = () => ({ s: 0, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.s = c; return this; }, json(o) { this.o = o; }, end() {} });
const call = async (req) => { const r = R(); await gallery({ headers: {}, query: {}, ...req }, r); return r; };
let pass = 0, total = 0; const ok = (c, m) => { total++; if (c) pass++; cl(c ? "PASS" : "FAIL", m); };
let calls = [], reply = null;
global.fetch = async (u, o) => { calls.push(u); if (reply instanceof Error) throw reply; return { ok: reply.status === 200, status: reply.status, json: async () => reply.body }; };
(async () => {
  let r = await call({ method: "GET" });
  ok(r.s === 503 && r.o.error === "gallery_storage_not_configured" && calls.length === 0, "1. без хранилища и без источника: 503, внешних запросов нет");
  process.env.GALLERY_SOURCE_URL = "http://evil.example/api/gallery";
  r = await call({ method: "GET" });
  ok(r.s === 503 && calls.length === 0, "2. источник не по https не используется");
  process.env.GALLERY_SOURCE_URL = "https://dameligappar.kz/api/gallery";
  reply = { status: 200, body: { ok: true, items: [
    { url: "https://res.cloudinary.com/demo/image/upload/v1/dameli-gappar/a.jpg", type: "image", title: "Классика", label: "2D", metadataSet: true, createdAt: "2026-11-01" },
    { url: "https://evil.example/x.jpg", type: "image" },
    { url: "javascript:alert(1)", type: "image" },
    { url: "https://res.cloudinary.com/demo/video/upload/v1/dameli-gappar/b.mp4", type: "video", extra: "<script>" },
    { url: "https://res.cloudinary.com/demo/raw/upload/v1/c.pdf", type: "raw" } ] } };
  r = await call({ method: "GET" });
  ok(r.s === 200 && r.o.mirror === true && r.o.items.length === 2, "3. показ с основного сайта: только фото и видео из Cloudinary");
  ok(r.o.items[0].label === "2D" && r.o.items[0].metadataSet === true && !("extra" in r.o.items[1]), "4. подписи сохраняются, лишние поля отбрасываются");
  calls = [];
  for (const m of ["POST", "PATCH", "DELETE"]) { r = await call({ method: m, body: {} }); ok(r.s === 503 && calls.length === 0, `5. ${m} в режиме показа запрещён (503), к источнику не обращаемся`); }
  reply = { status: 500, body: {} };
  r = await call({ method: "GET" });
  ok(r.s === 502, "6. источник не ответил: 502, страница покажет аккуратную заглушку");
  reply = new Error("timeout");
  r = await call({ method: "GET" });
  ok(r.s === 502, "7. сетевая ошибка или таймаут: 502");
  console.log = cl; console.error = ce; console.log(`\nИтого: ${pass}/${total}`); process.exit(pass === total ? 0 : 1);
})();
