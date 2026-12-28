import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { openStore } from "./deskflow/store.js";
const files = [
  "deskflow/index.html",
  "deskflow/app.js",
  "style.css",
  "index.html",
  "portfolio.css",
  "portfolio.js",
  "Tran-Trung-Hieu-VI.pdf",
  "Tran-Trung-Hieu-EN.pdf",
  "workbench.svg",
  "tran-trung-hieu.png",
  "mark.svg",
  "queue.png",
  "ledger.png",
  "dau-vong.png",
  "den-hoi.png",
  "gon-anh.png",
  "be-regular.ttf",
  "be-bold.ttf",
  "tools.css",
  "deskflow.png",
  "deskflow-online.png",
  "routelab.png",
  "chia-tien/index.html",
  "chia-tien/app.js",
  "chia-tien/split.js",
  "gon-anh/index.html",
  "gon-anh/app.js",
  "gon-anh/studio.css",
  "gon-anh/compress.js",
  "gon-anh/zip.js",
  "routelab/index.html",
  "routelab/app.js",
  "routelab/lab.css",
  "routelab/search.js",
  "routelab/plan.js",
];
export function server(store) {
  return createServer(async (req, res) => {
    const send = (code, data) =>
      res
        .writeHead(code, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify(data));
    try {
      const path =
        req.url.split("?")[0] === "/"
          ? "index.html"
          : req.url.split("?")[0].slice(1).replace(/\/$/, "/index.html");
      if (req.method === "GET" && files.includes(path)) {
        const mime = {
          html: "text/html",
          js: "text/javascript",
          css: "text/css",
          png: "image/png",
          pdf: "application/pdf",
          svg: "image/svg+xml",
          ttf: "font/ttf",
        }[path.split(".").pop()];
        return res
          .writeHead(200, { "Content-Type": mime + "; charset=utf-8" })
          .end(
            readFileSync(
              new URL(
                path.startsWith("deskflow/") ? path : "docs/" + path,
                import.meta.url,
              ),
            ),
          );
      }
      const match = path.match(/^api\/tickets\/(\d+)$/);
      if (path === "api/tickets" && req.method === "GET")
        return send(200, store.list());
      if (
        (path === "api/tickets" && req.method === "POST") ||
        (match && req.method === "PATCH")
      ) {
        if (req.headers["content-type"] !== "application/json")
          return send(415, { error: "Expected JSON" });
        if (
          req.headers.origin &&
          req.headers.origin !== "http://" + req.headers.host
        )
          return send(403, { error: "Origin mismatch" });
        let size = 0,
          chunks = [];
        for await (const chunk of req) {
          if ((size += chunk.length) > 4096)
            return send(413, { error: "Body too large" });
          chunks.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(chunks).toString()) ?? {};
        return match
          ? send(200, store.move(Number(match[1]), body))
          : send(201, store.create(body));
      }
      return send(404, { error: "Not found" });
    } catch (e) {
      if (e instanceof SyntaxError) return send(400, { error: "Invalid JSON" });
      send(e.status || 500, { error: e.status ? e.message : "Server error" });
    }
  });
}
if (import.meta.main) {
  const path = process.env.DB_PATH || "deskflow.sqlite";
  const seed = !existsSync(path);
  const store = openStore(path);
  if (seed)
    for (const [title, owner, priority, status] of [
      ["Replace worn laptop charger", "Linh Tran", "Low", "Resolved"],
      ["Update meeting room display", "Minh Le", "Medium", "Resolved"],
      ["Restore missing project folder", "An Pham", "High", "Working"],
      ["Set up workstation for new hire", "Linh Tran", "Medium"],
      ["Fix printer queue on floor 3", "An Pham", "Low"],
      ["Investigate intermittent VPN drops", "Minh Le", "High", "Working"],
      ["Reset access to finance dashboard", "Linh Tran", "High"],
    ]) {
      const ticket = store.create({ title, owner, priority });
      if (status) store.move(ticket.id, { status, version: 1 });
    }
  server(store).listen(3000, "127.0.0.1", () =>
    console.log("http://127.0.0.1:3000/deskflow/"),
  );
}
