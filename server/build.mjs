import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import { extname, join } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2"
};
const files = {};
async function include(folder, prefix = "") {
  for (const item of await readdir(folder, { withFileTypes: true })) {
    const disk = join(folder, item.name);
    const route = `${prefix}/${item.name}`;
    if (item.isDirectory()) {
      await include(disk, route);
    } else if (types[extname(item.name)]) {
      files[route] = { type: types[extname(item.name)], data: (await readFile(disk)).toString("base64") };
    }
  }
}
await include("site");
const [catalog, handler] = await Promise.all([
  readFile("site/catalogo.js", "utf8"), readFile("server/worker.mjs", "utf8")
]);
await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
await writeFile("dist/server/index.js", `const SITE_FILES = ${JSON.stringify(files)};\n${catalog}\n${handler}`);
await writeFile("dist/.openai/hosting.json", await readFile(".openai/hosting.json"));
