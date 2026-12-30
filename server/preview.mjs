import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import "./build.mjs";
import { env } from "node:process";

const { default: worker } = await import("../dist/server/index.js");
const db = new DatabaseSync(env.ZERO71_PREVIEW_DB || ":memory:");
db.exec(readFileSync("drizzle/0000_catalogo.sql", "utf8"));
const DB = {
  prepare(query) {
    const statement = db.prepare(query);
    return { first: () => statement.get(), bind: (...values) => ({ first: () => statement.get(...values) }) };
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
    const response = await worker.fetch(new Request(`http://${incoming.headers.host}${incoming.url}`, options), { DB, ADMIN_EMAIL: "preview@example.invalid" });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (!response.body) outgoing.end();
    else Readable.fromWeb(response.body).pipe(outgoing);
  } catch {
    outgoing.writeHead(500).end("Falha na prévia.");
  }
});
server.listen(port, host, () => console.log(`Zero71 em http://${host}:${port}/`));
