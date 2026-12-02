/* 本地联调服务器：静态托管 dist/ + 把 /opcapi 反向代理到线上云函数（绕过浏览器跨域限制） */
const http = require("http"), fs = require("fs"), path = require("path"), https = require("https");
const ROOT = path.join(__dirname, "..", "docs");
const UP = { host: "www.fanxinkj.xyz", path: "/opcapi" };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".md": "text/markdown; charset=utf-8" };
http.createServer((req, res) => {
  if (req.url.split("?")[0] === "/opcapi") {
    let body = [];
    req.on("data", c => body.push(c));
    req.on("end", () => {
      const buf = Buffer.concat(body);
      const r = https.request({ host: UP.host, path: UP.path, method: "POST", headers: { "Content-Type": "application/json", "Content-Length": buf.length, Origin: "https://" + UP.host } }, up => {
        res.writeHead(up.statusCode || 200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
        up.pipe(res);
      });
      r.on("error", e => { res.writeHead(502); res.end(JSON.stringify({ code: 502, msg: "上游不可达：" + e.message })); });
      r.end(buf);
    });
    return;
  }
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/") p = "/index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(f).pipe(res);
}).listen(8899, "127.0.0.1", () => console.log("http://127.0.0.1:8899"));
