import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { serveApi } from "./node.ts";

const root = resolve("dist"), port = Number(process.env.PORT) || 4173;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

createServer((req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  if (path.startsWith("/api/")) return void serveApi(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); });
  let file: string;
  try { file = normalize(join(root, decodeURIComponent(path))); } catch { return void res.writeHead(400).end(); }
  if (file !== root && !file.startsWith(root + sep)) return void res.writeHead(404).end();
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, "index.html");
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Fingertip on http://localhost:${port}`));
