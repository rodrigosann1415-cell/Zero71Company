import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import "./build.mjs";
import { env } from "node:process";

const { default: worker } = await import("../dist/server/index.js");
const db = new DatabaseSync(env.ZERO71_PREVIEW_DB || ":memory:");
db.exec(readFileSync("drizzle/0000_catalogo.sql", "utf8"));
db.exec(readFileSync("drizzle/0001_vendas.sql","utf8"));
const DB = {
  batch(list) {
    db.exec("BEGIN");
    try { const results=list.map(q=>q.all()); db.exec("COMMIT"); return results }
    catch(e) { db.exec("ROLLBACK"); throw e }
  },
  prepare(query) {
    const statement = db.prepare(query);
    const bind=(...v)=>({first:()=>statement.get(...v),all:()=>({results:statement.all(...v)}),run:()=>statement.run(...v)});
    return {...bind(),bind};
  }
};

const videos = new Map();
const BUCKET = {
  async put(key, bytes) { videos.set(key, bytes.slice()); },
  async head(key) {
    const bytes = videos.get(key);
    return bytes ? { size: bytes.length } : null;
  },
  async get(key, options = {}) {
    const bytes = videos.get(key);
    if (!bytes) return null;
    const match = /^bytes=(\d*)-(\d*)$/.exec(options.range?.get("range") ?? "");
    if (!match) return { size: bytes.length, body: bytes };
    const offset = match[1] ? Number(match[1]) : Math.max(0, bytes.length - Number(match[2]));
    const last = match[1] && match[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
    if (offset > last || offset >= bytes.length) throw new Error("Range not satisfiable (10039)");
    return { size: bytes.length, range: { offset, length: last - offset + 1 }, body: bytes.slice(offset, last + 1) };
  }
};

const portArg = process.argv.findIndex(value => value === "--port");
const port = Number((portArg >= 0 ? process.argv[portArg + 1] : null) || env.PORT || 4173);
const host = "127.0.0.1";
const server = createServer(async (incoming, outgoing) => {
  const headers = new Headers(incoming.headers);
  headers.delete("oai-authenticated-user-id");
  headers.delete("oai-authenticated-user-email");
  // A prévia local simula a sessão do proprietário exclusivamente no servidor local.
  if (env.ZERO71_PREVIEW_ANONYMOUS !== "1") {
    headers.set("oai-authenticated-user-id", "preview-owner");
    headers.set("oai-authenticated-user-email", "preview@example.invalid");
  }
  const method = incoming.method;
  const options = { method, headers };
  if (method !== "GET" && method !== "HEAD") Object.assign(options, { body: Readable.toWeb(incoming), duplex: "half" });
  try {
    const response = await worker.fetch(new Request(`http://${incoming.headers.host}${incoming.url}`, options), { DB, BUCKET, ADMIN_EMAIL: "preview@example.invalid" });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (!response.body) outgoing.end();
    else Readable.fromWeb(response.body).pipe(outgoing);
  } catch {
    outgoing.writeHead(500).end("Falha na prévia.");
  }
});
server.listen(port, host, () => console.log(`Zero71 em http://${host}:${port}/`));
