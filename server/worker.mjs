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
        catalog: { products, combo: { ...stored.combo, products: stored.combo.products.filter(id => visibleIds.has(id)) } },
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
    headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'";
  }
  return new Response(request.method === "HEAD" ? null : Uint8Array.from(atob(file.data), character => character.charCodeAt(0)), { headers });
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/catalog") return catalogResponse(request, env, url);
    return serveFile(request, url.pathname);
  }
};
