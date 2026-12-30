const requestHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin"
};
const maxBody = 850000;

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...requestHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function canManage(request, env) {
  const id = request.headers.get("oai-authenticated-user-id");
  if (!id) return false;
  const allowedEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
  const email = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  return Boolean(allowedEmail && email === allowedEmail);
}

async function readRequest(request) {
  if (!request.body || Number(request.headers.get("content-length")) > maxBody) {
    throw new Error("O catálogo enviado é grande demais.");
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = "";
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      length += chunk.value.byteLength;
      if (length > maxBody) {
        await reader.cancel();
        throw new Error("O catálogo enviado é grande demais.");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

async function catalogResponse(request, env, url) {
  if (!env.DB) return json({ error: "Banco de dados indisponível." }, 503);
  const allowed = canManage(request, env);
  try {
    if (request.method === "GET") {
      const row = await env.DB.prepare("SELECT revision, payload FROM catalog_state WHERE id = 1").first();
      const stored = row ? JSON.parse(row.payload) : Zero71.seed;
      const products = allowed ? stored.products : stored.products.filter(product => product.visible);
      const visibleIds = new Set(products.map(product => product.id));
      return json({
        catalog: { store: stored.store || Zero71.defaults, products, combo: { ...stored.combo, products: stored.combo.products.filter(id => visibleIds.has(id)) } },
        revision: row?.revision || 0,
        canManage: allowed
      });
    }
    if (request.method !== "PUT") return json({ error: "Método não aceito." }, 405);
    if (!allowed) return json({ error: "O acesso ao painel é restrito." }, 403);
    if (request.headers.get("origin") !== url.origin || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") || "")) {
      return json({ error: "Origem ou formato de solicitação inválido." }, 403);
    }

    let catalog;
    let expected;
    try {
      const data = await readRequest(request);
      if (!data || !Number.isSafeInteger(data.revision) || data.revision < 0) throw new Error("Versão inválida.");
      expected = data.revision;
      catalog = Zero71.validate(data.catalog);
    } catch (error) {
      return json({ error: error instanceof SyntaxError ? "O catálogo recebido é inválido." : error.message }, 400);
    }

    const payload = JSON.stringify(catalog);
    const updated = expected === 0
      ? await env.DB.prepare("INSERT INTO catalog_state (id, revision, payload) VALUES (1, 1, ?) ON CONFLICT(id) DO NOTHING RETURNING revision").bind(payload).first()
      : await env.DB.prepare("UPDATE catalog_state SET revision = revision + 1, payload = ? WHERE id = 1 AND revision = ? RETURNING revision").bind(payload, expected).first();
    if (!updated) {
      return json({ error: "A vitrine foi atualizada em outra sessão. Feche e reabra o painel antes de salvar novamente." }, 409);
    }
    return json({ catalog, revision: updated.revision, canManage: allowed });
  } catch (error) {
    console.error("Falha no catálogo", error?.message || "erro desconhecido");
    return json({ error: "Não foi possível acessar o catálogo. Tente novamente." }, 503);
  }
}

const videoKey = /^[a-z0-9-]{1,70}\.(mp4|webm)$/;
const videoLimit = 24_000_000;

function hasVideoSignature(bytes, type) {
  if (bytes.length < 16) return false;
  return type === "video/mp4"
    ? bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
    : bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
}

async function uploadVideo(request, env, url) {
  if (request.method !== "POST") return json({ error: "Método não aceito." }, 405);
  if (!canManage(request, env) || request.headers.get("origin") !== url.origin) return json({ error: "Acesso restrito." }, 403);
  if (!env.BUCKET) return json({ error: "O armazenamento de vídeo está indisponível." }, 503);
  const type = request.headers.get("content-type");
  if (!["video/mp4", "video/webm"].includes(type) || !request.body) return json({ error: "Envie um vídeo MP4 ou WebM." }, 415);
  if (Number(request.headers.get("content-length")) > videoLimit) return json({ error: "O limite por vídeo é de 24 MB." }, 413);
  const parts = [];
  let size = 0;
  const reader = request.body.getReader();
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > videoLimit) {
        await reader.cancel();
        return json({ error: "O limite por vídeo é de 24 MB." }, 413);
      }
      parts.push(chunk.value);
    }
    const video = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      video.set(part, offset);
      offset += part.byteLength;
    }
    if (!hasVideoSignature(video, type)) return json({ error: "O arquivo não parece um vídeo válido para esse formato." }, 415);
    const key = `${crypto.randomUUID()}.${type === "video/mp4" ? "mp4" : "webm"}`;
    await env.BUCKET.put(key, video, { httpMetadata: { contentType: type } });
    return json({ video: `api/videos/${key}` }, 201);
  } catch {
    return json({ error: "Não foi possível armazenar o vídeo agora." }, 503);
  } finally {
    reader.releaseLock();
  }
}

async function serveVideo(request, env, key) {
  const match = videoKey.exec(key);
  if (!match || !env.BUCKET || !env.DB) return new Response("Vídeo indisponível.", { status: 404, headers: requestHeaders });
  if (!["GET", "HEAD"].includes(request.method)) return new Response("Método não aceito.", { status: 405, headers: requestHeaders });
  const path = `api/videos/${key}`;
  try {
    if (!canManage(request, env)) {
      const row = await env.DB.prepare("SELECT payload FROM catalog_state WHERE id = 1").first();
      const products = row ? JSON.parse(row.payload).products : Zero71.seed.products;
      if (!products.some(item => item.visible && item.video === path)) return new Response("Vídeo indisponível.", { status: 404, headers: requestHeaders });
    }
    const headers = {
      ...requestHeaders, "Cache-Control": "private, max-age=300",
      "Accept-Ranges": "bytes", "Content-Type": match[1] === "mp4" ? "video/mp4" : "video/webm"
    };
    const partial = request.headers.has("range") && !request.headers.has("if-range");
    let object;
    try {
      object = request.method === "HEAD" ? await env.BUCKET.head(key)
        : await env.BUCKET.get(key, partial ? { range: request.headers } : {});
    } catch (error) {
      if (!String(error.message).endsWith("(10039)")) throw error;
      const known = await env.BUCKET.head(key);
      if (!known) return new Response("Vídeo indisponível.", { status: 404, headers: requestHeaders });
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${known.size}` } });
    }
    if (!object) return new Response("Vídeo indisponível.", { status: 404, headers: requestHeaders });
    headers["Content-Length"] = String(object.size);
    if (object.httpEtag) headers.ETag = object.httpEtag;
    const part = partial ? object.range : null;
    if (part && part.length < object.size) {
      headers["Content-Length"] = String(part.length);
      headers["Content-Range"] = `bytes ${part.offset}-${part.offset + part.length - 1}/${object.size}`;
      return new Response(object.body, { status: 206, headers });
    }
    return new Response(request.method === "HEAD" ? null : object.body, { headers });
  } catch {
    return new Response("Não foi possível carregar este vídeo.", { status: 503, headers: requestHeaders });
  }
}

function serveFile(request, pathname) {
  if (!["GET", "HEAD"].includes(request.method)) return new Response("Método não aceito.", { status: 405 });
  const path = pathname === "/" ? "/index.html" : pathname;
  const file = Object.hasOwn(SITE_FILES, path) ? SITE_FILES[path] : null;
  if (!file) return new Response("Página não encontrada.", { status: 404, headers: requestHeaders });
  const isHtml = file.type.startsWith("text/html");
  const headers = {
    ...requestHeaders,
    "Content-Type": file.type,
    "Cache-Control": path.startsWith("/assets/") ? "public, max-age=86400" : "no-cache"
  };
  if (isHtml) {
    headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' https: data:; media-src 'self' https: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'";
  }
  return new Response(request.method === "HEAD" ? null : Uint8Array.from(atob(file.data), character => character.charCodeAt(0)), { headers });
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/catalog") return catalogResponse(request, env, url);
    if (url.pathname === "/api/videos") return uploadVideo(request, env, url);
    if (url.pathname.startsWith("/api/videos/")) return serveVideo(request, env, url.pathname.slice("/api/videos/".length));
    if (url.pathname === "/painel.html" || url.pathname === "/painel.js") {
      if (!canManage(request, env)) return new Response("Acesso restrito.", { status: 403, headers: requestHeaders });
    }
    if (url.pathname === "/" && url.searchParams.get("painel") === "1" && canManage(request, env)) {
      return Response.redirect(new URL("/painel.html", url), 302);
    }
    return serveFile(request, url.pathname);
  }
};
