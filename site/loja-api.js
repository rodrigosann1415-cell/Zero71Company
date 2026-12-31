"use strict";

(() => {
  const Z = Zero71;
  const localFile = location.protocol === "file:";
  const preview = new URLSearchParams(location.search).get("prever") === "1";
  const endpoint = new URL("api/catalog", location.href);
  const publishedFile = new URL("catalogo-publico.json", location.href);
  let published = Z.seed;
  let revision = 0;
  let mode = localFile ? "local" : "connecting";
  let adminAllowed = localFile;

  function localDraft() {
    const stored = Z.readLocal(Z.keys.catalog);
    if (!stored) return null;
    try { return Z.validate(stored); }
    catch { return null; }
  }

  function snapshot(forAdmin = false) {
    const useDraft = mode === "local" && (forAdmin || preview || localFile);
    return { catalog: (useDraft && localDraft()) || published, revision, mode, adminAllowed };
  }

  async function publicCatalog() {
    if (!localFile) {
      const response = await fetch(publishedFile, { cache: "no-cache", headers: { Accept: "application/json" } });
      const legacyGitHub = response.status === 404 && location.hostname.endsWith(".github.io");
      if (!legacyGitHub) {
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
          throw new Error("Não foi possível carregar o catálogo publicado.");
        }
        published = Z.validate(await response.json());
      }
    }
    mode = "local";
    adminAllowed = true;
  }

  async function refresh() {
    try {
      if (localFile || location.hostname.endsWith(".github.io")) {
        await publicCatalog();
        return snapshot();
      }
      const response = await fetch(endpoint, { cache: "no-store", headers: { Accept: "application/json" } });
      const validJson = response.headers.get("content-type")?.includes("application/json");
      if (response.status === 404 || (response.ok && !validJson)) {
        await publicCatalog();
        return snapshot();
      }
      if (!response.ok || !validJson) throw new Error("Falha ao carregar o catálogo.");
      const data = await response.json();
      published = Z.validate(data.catalog);
      revision = data.revision;
      mode = "online";
      adminAllowed = data.canManage === true;
    } catch {
      mode = "unavailable";
      adminAllowed = false;
    }
    return snapshot();
  }

  async function publish(next, expectedRevision) {
    const valid = Z.validate(next);
    if (!adminAllowed) throw new Error("Seu acesso não permite salvar o catálogo.");
    if (mode === "local") {
      if (!Z.writeLocal(Z.keys.catalog, valid)) throw new Error("O navegador não conseguiu salvar. Libere espaço ou reduza as fotos.");
      return snapshot(true);
    }
    const response = await fetch(endpoint, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ catalog: valid, revision: expectedRevision })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Não foi possível salvar agora.");
    published = Z.validate(result.catalog);
    revision = result.revision;
    return snapshot(true);
  }

  async function uploadVideo(file, type) {
    if (mode !== "online" || !adminAllowed) throw new Error("O envio direto exige acesso ao painel online.");
    const response = await fetch(new URL("api/videos", location.href), {
      method: "POST", headers: { "Content-Type": type }, body: file
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Não foi possível enviar o vídeo.");
    return Z.validateVideo(data.video);
  }

  const ready = refresh();
  globalThis.ZeroData = { ready, snapshot, refresh, publish, uploadVideo };
})();
