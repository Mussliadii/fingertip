import type { IncomingMessage, ServerResponse } from "node:http";
import { handle } from "./api.ts";

export async function serveApi(req: IncomingMessage, res: ServerResponse) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 8_000_000) { res.writeHead(413, { "content-type": "application/json", connection: "close" }).end('{"error":"That picture is too large."}'); return; }
    chunks.push(c);
  }
  const forwarded = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  const r = await handle(new Request(`http://local${req.url}`, { method: req.method, body: chunks.length ? Buffer.concat(chunks) : undefined }), forwarded || req.socket.remoteAddress || "?");
  res.writeHead(r.status, { "content-type": "application/json" }).end(await r.text());
}
