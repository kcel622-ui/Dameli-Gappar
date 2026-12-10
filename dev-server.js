// Локальный сервер без зависимостей: статика + /api/* (то же, что делает Vercel). Запуск: npm start
const http = require("http"), fs = require("fs"), path = require("path");
const PUB = path.join(__dirname, "public");
const T = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain", ".xml": "application/xml" };
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"); let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (u.pathname.startsWith("/api/")) {
      const gm = u.pathname.match(/^\/api\/google\/([a-z]+)$/); let h;
      try { h = gm ? require("./api/google/[action].js") : require("./api/" + u.pathname.slice(5).replace(/[^a-z]/g, "") + ".js"); } catch (e) { res.statusCode = 404; return res.end(); }
      req.query = Object.fromEntries(u.searchParams); if (gm) req.query.action = gm[1]; try { req.body = body ? JSON.parse(body) : {}; } catch (e) { req.body = {}; }
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
      return h(req, res);
    }
    let f = path.join(PUB, u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end("Not found"); }
    res.setHeader("Content-Type", T[path.extname(f)] || "application/octet-stream"); fs.createReadStream(f).pipe(res);
  });
}).listen(process.env.PORT || 3000, () => console.log("http://localhost:" + (process.env.PORT || 3000)));
