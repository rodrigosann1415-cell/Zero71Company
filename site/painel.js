"use strict";

(() => {
  const Z = Zero71;
  const shop = ZeroData;
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const body = document.querySelector("#admin-body");
  let view = "products";
  let selected = "";
  let draft;
  let snapshot;
  let busy = false;
  const uploads = new Map();
  let pendingVideo;

  const esc = Z.escape;
  const amount = cents => cents === null ? "" : (cents / 100).toFixed(2).replace(".", ",");
  const pressed = condition => String(condition);
  const offerValue = (item, catalog) => {
    const price = Z.itemPrice(item, catalog);
    return price === null ? "Sob consulta" : Z.value(price);
  };

  function productEditor(product) {
    const categoryNames = [...new Set(["Camisetas", "Polos", "Bermudas", "Kits", "Acessórios", ...draft.products.map(item => item.category)])];
    const stockImage = Z.photos.some(photo => photo.path === product.image);
    const external = !stockImage && product.image.startsWith("https://") ? product.image : "";
    const image = product.image || Z.photos[0].path;
    const position = draft.products.findIndex(item => item.id === product.id);
    const list = draft.products.map(item => `<button type="button" data-admin-product="${esc(item.id)}" aria-pressed="${pressed(item.id === selected)}">
      <img src="${esc(item.image)}" alt="" loading="lazy"><span><strong>${esc(item.name)}</strong><small>${item.visible ? offerValue(item, draft) : "Oculta na vitrine"}</small><small>${item.stock === null ? "Estoque sem limite cadastrado" : `Estoque: ${item.stock}`}</small></span>
    </button>`).join("");
    return `<div class="admin-layout">
      <aside class="admin-sidebar" aria-label="Peças cadastradas">
        <button class="button button-outline" type="button" data-new>${icon("plus")} Nova peça</button>
        <div class="admin-list">${list || '<p class="empty-state">Nenhuma peça cadastrada.</p>'}</div>
      </aside>
      <form class="admin-fields" data-editor="product">
        <h3>${product.id ? "Editar peça" : "Cadastrar peça"}</h3>
        <div class="admin-columns">
          <label>Nome<input name="name" value="${esc(product.name)}" required maxlength="75"></label>
          <label>Categoria<input name="category" list="admin-categories" value="${esc(product.category)}" required maxlength="32"></label>
        </div>
        <datalist id="admin-categories">${categoryNames.map(category => `<option value="${esc(category)}"></option>`).join("")}</datalist>
        <div class="admin-columns">
          <label>Preço normal em R$<input name="price" value="${amount(product.price)}" inputmode="decimal" placeholder="120,00"></label>
          <label>Preço promocional em R$<input name="sale" value="${amount(product.sale)}" inputmode="decimal" placeholder="89,90"></label>
        </div>
        <p class="admin-note">Deixe os dois valores vazios para exibir “Sob consulta”.</p>
        <div class="admin-columns">
          <h3>Variações e fotos</h3>
          <label>Cores separadas por vírgula<input name="colors" placeholder="Branco, Preto, Verde" value="${esc((product.colors||[]).join(", "))}"></label>
          <label>Fotos extras (até 6)<input name="gallery" type="file" accept="image/jpeg,image/webp,image/png" multiple></label>
          <div class="variants">${(product.gallery||[]).map((url,i)=>`<label><img alt="Foto ${i+1}" width="62" height="72" src="${esc(url)}"><input type="checkbox" name="removePic" value="${i}"><span>Remover</span></label>`).join("")}</div>
          <p class="admin-note">Preencha a grade para substituir o estoque geral. Nela, campos vazios contam como zero. Limpe os quatro para voltar ao geral. As cores compartilham o estoque.</p>
          <div class="admin-columns">${["P","M","G","GG"].map(k=>`<label>Estoque ${k}<input name="qty${k}" type="number" min="0" max="99999" value="${product.grade?.[k]??""}"></label>`).join("")}</div>
          <label>Quantidade em estoque<input name="quantity" type="number" value="${product.stock ?? ""}" min="0" max="99999" step="1" placeholder="Sem limite cadastrado"></label>
          <label>Posição na vitrine<input name="position" type="number" value="${position < 0 ? 1 : position + 1}" min="1" max="${Math.max(1, draft.products.length + (position < 0 ? 1 : 0))}" step="1"></label>
        </div>
        <label class="check-field"><input type="checkbox" name="showStock" ${product.showStock ? "checked" : ""}> Mostrar quantidade na vitrine</label>
        <p class="admin-note">Deixe a quantidade vazia para vender sob disponibilidade. Zero impede novas inclusões na sacola. Atualize após confirmar a venda.</p>
        <label>Descrição<textarea name="description" maxlength="450" rows="2">${esc(product.description)}</textarea></label>
        <div class="admin-image-field">
          <img class="admin-thumb" src="${esc(image)}" alt="Prévia da foto">
          <label>Foto do acervo<select name="stock"><option value="">Manter a imagem atual</option>
            ${Z.photos.map(photo => `<option value="${photo.path}" ${photo.path === product.image ? "selected" : ""}>${esc(photo.name)}</option>`).join("")}
          </select></label>
        </div>
        <div class="admin-columns">
          <label>URL de outra foto<input name="url" type="url" value="${esc(external)}" placeholder="https://…"></label>
          <label>Enviar foto do dispositivo<input name="upload" type="file" accept="image/jpeg,image/png,image/webp"></label>
        </div>
        <fieldset class="admin-photo-group admin-video-group">
          <legend>Vídeo do produto (opcional)</legend>
          <label>Link do vídeo<input name="video" value="${esc(product.video || "")}" maxlength="700" placeholder="https://.../video.mp4"></label>
          <label>Selecionar arquivo de vídeo<input type="file" name="videoFile" accept=".mp4,.webm,video/mp4,video/webm"></label>
          ${snapshot.mode === "local" ? '<p class="admin-note">No GitHub Pages, você também pode colocar o arquivo na pasta <code>site/assets/videos</code> e informar o caminho <code>assets/videos/nome.mp4</code>.</p>' : '<p class="admin-note">MP4 ou WebM de até 24 MB. O vídeo aparece junto às fotos no detalhe do produto.</p>'}
          <button type="button" class="button button-outline" data-download-video hidden>Baixar vídeo para publicar</button>
          <video class="admin-video-preview" controls playsinline preload="metadata" ${product.video ? `src="${esc(product.video)}"` : "hidden"} aria-label="Prévia do vídeo da peça"></video>
        </fieldset>
        <label class="check-field"><input type="checkbox" name="visible" ${product.visible ? "checked" : ""}> Mostrar na vitrine</label>
        <div class="admin-actions">
          <button class="button button-accent" type="submit">Salvar peça</button>
          ${product.id ? '<button class="button button-outline admin-danger" type="button" data-remove>Excluir peça</button>' : ""}
        </div>
      </form>
    </div>`;
  }

  function comboEditor() {
    const combo = draft.combo;
    return `<form class="admin-fields" data-editor="combo">
      <h3>Cupons de desconto</h3>
      <label>Um código e percentual por linha<textarea name="coupons" placeholder="BEMVINDO 10">${esc((draft.coupons||[]).map(c=>c.code+" "+c.percent).join("\n"))}</textarea></label>
      <p class="admin-note">O desconto incide sobre os valores conhecidos após o combo. Remova a linha para desativar. Os códigos são públicos.</p>
      <h3>Promoção em quantidade</h3>
      <label class="check-field"><input name="enabled" type="checkbox" ${combo.enabled ? "checked" : ""}> Ativar combo na vitrine</label>
      <div class="admin-columns">
        <label>Valor de 1 peça em R$<input name="unit" inputmode="decimal" value="${amount(combo.unit)}" placeholder="69,00"></label>
        <label>Valor de 2 peças em R$<input name="pair" inputmode="decimal" value="${amount(combo.pair)}" placeholder="120,00"></label>
      </div>
      <p class="admin-note">A sacola aplica o desconto a cada par de peças marcadas. Peças com promoção individual ficam fora do combo.</p>
      <div class="admin-choice-list" aria-label="Peças participantes">
        ${draft.products.map(item => `<label class="check-field">
          <input type="checkbox" name="participant" value="${esc(item.id)}" ${combo.products.includes(item.id) ? "checked" : ""} ${item.sale !== null ? "disabled" : ""}>
          <span>${esc(item.name)} ${item.sale !== null ? "· oferta individual" : !item.visible ? "· oculta" : ""}</span>
        </label>`).join("") || '<p>Nenhuma peça cadastrada.</p>'}
      </div>
      <div class="admin-actions"><button class="button button-accent" type="submit">Salvar combo</button></div>
    </form>`;
  }

  function status(text, error = false) {
    const output = document.querySelector("#admin-status");
    if (!output) return;
    output.textContent = text;
    output.dataset.error = String(error);
  }

  function selectedItem() {
    return draft.products.find(item => item.id === selected) ||
      { id: "", name: "", category: "", price: null, sale: null, description: "", image: "", visible: true, stock: null, showStock: false, video: "" };
  }

  const tabs = [
    ["products", "Produtos e estoque"], ["combo", "Promoções"],
    ["categories", "Categorias"], ["store", "Loja e WhatsApp"]
  ];

  function storeInput(key, label, options = "") {
    return `<label>${label}<input name="${key}" value="${esc(draft.store[key])}" ${options}></label>`;
  }

  function imageEditor(key, label, allowAutomatic = false) {
    const image = draft.store[key];
    const url = image.startsWith("https://") ? image : "";
    const images = key === "logo" ? [{ name: "Logo original da Zero71", path: Z.defaults.logo }] : Z.photos;
    return `<fieldset class="admin-photo-group" data-store-image="${key}">
      <legend>${label}</legend>
      <div class="admin-image-field"><img class="admin-thumb" src="${esc(image || Z.defaults.logo)}" alt="">
        <label>Imagem do acervo<select name="${key}-asset"><option value="">Manter a imagem atual</option>
          ${allowAutomatic ? '<option value="@auto">Usar foto da peça em destaque</option>' : ""}
          ${images.map(photo => `<option value="${photo.path}" ${photo.path === image ? "selected" : ""}>${esc(photo.name)}</option>`).join("")}
        </select></label></div>
      <div class="admin-columns">
        <label>URL de imagem HTTPS<input name="${key}-url" type="url" value="${esc(url)}" placeholder="https://…"></label>
        <label>Enviar imagem<input name="${key}-upload" type="file" accept="image/jpeg,image/png,image/webp"></label>
      </div>
    </fieldset>`;
  }

  function storeEditor() {
    const store = draft.store;
    return `<form class="admin-fields" data-editor="store">
      <details class="admin-section" open><summary>Identidade e contatos</summary>
        <div class="admin-columns">
          ${storeInput("name", "Nome da loja", "maxlength=55 required")}
          ${storeInput("whatsapp", "WhatsApp da loja", 'type=tel maxlength=28 placeholder="+55 (71) 9XXXX-XXXX"')}
          ${storeInput("instagram", "Endereço do Instagram", 'type=url maxlength=220 placeholder="https://www.instagram.com/sua-loja/"')}
          ${storeInput("footer", "Texto do rodapé", "maxlength=180")}
        </div>
        <p class="admin-note">O WhatsApp recebe o pedido preenchido. O cliente revisa e envia na conversa.</p>
        ${imageEditor("logo", "Logo da loja")}
      </details>
      <details class="admin-section"><summary>Capa, cores e apresentação</summary>
        <div class="admin-columns">
          ${storeInput("accent", "Cor de destaque", "type=color")}
          <label>Tema inicial<select name="theme"><option value="dark" ${store.theme === "dark" ? "selected" : ""}>Noite</option><option value="light" ${store.theme === "light" ? "selected" : ""}>Dia</option></select></label>
          ${storeInput("kicker", "Texto curto da capa", "maxlength=60")}
          ${storeInput("heroTop", "Título da capa, primeira linha", "maxlength=32 required")}
          ${storeInput("heroBottom", "Título da capa, segunda linha", "maxlength=32")}
          ${storeInput("offersTitle", "Título das ofertas", "maxlength=64 required")}
          ${storeInput("catalogTitle", "Título do catálogo", "maxlength=64 required")}
        </div>
        <label class="check-field"><input name="intro" type="checkbox" ${store.intro ? "checked" : ""}> Mostrar abertura com a logo</label>
        ${imageEditor("heroPhoto", "Foto principal da capa", true)}
        ${imageEditor("heroBack", "Segunda foto da capa")}
      </details>
      <details class="admin-section"><summary>Seção de divulgação</summary>
        <div class="admin-columns">
          ${storeInput("editorialTop", "Título, primeira linha", "maxlength=72 required")}
          ${storeInput("editorialBottom", "Título, segunda linha", "maxlength=72")}
        </div>
        <label>Descrição<textarea name="editorialText" rows="3" maxlength="320">${esc(store.editorialText)}</textarea></label>
        ${imageEditor("editorialPhoto", "Foto de divulgação")}
        ${imageEditor("editorialDetail", "Segunda foto de divulgação")}
      </details>
      <details class="admin-section"><summary>Agradecimento do pedido</summary>
        ${storeInput("thanksTitle", "Título do agradecimento", "maxlength=72 required")}
        <label>Mensagem<textarea name="thanksText" required rows="3" maxlength="300">${esc(store.thanksText)}</textarea></label>
      </details>
      <div class="admin-actions"><button class="button button-accent" type="submit">Salvar configurações da loja</button></div>
    </form>`;
  }

  function categoryEditor() {
    const categories = [...new Set(draft.products.map(product => product.category))];
    if (!categories.length) return '<p class="empty-state">Cadastre uma peça para criar sua primeira categoria.</p>';
    return `<div class="admin-categories">${categories.map(category => `<form class="admin-category" data-editor="category">
      <input type="hidden" name="original" value="${esc(category)}">
      <label>Categoria ${esc(category)}<input name="rename" value="${esc(category)}" required maxlength="32"></label>
      <p class="admin-note">${draft.products.filter(product => product.category === category).length} peça(s) cadastrada(s)</p>
      <button class="button button-outline" type="submit">Renomear categoria</button>
    </form>`).join("")}</div><p class="admin-note">Para criar uma categoria, use um novo nome no cadastro da peça.</p>`;
  }

  function render(message = "") {
    uploads.clear();
    clearVideo();
    if (!snapshot.adminAllowed) {
      body.innerHTML = `<p class="empty-state">${snapshot.mode === "unavailable" ? "O painel não conseguiu carregar o catálogo. Recarregue para tentar novamente." : "O painel está disponível para o responsável pela loja."}</p>`;
      return;
    }
    const local = snapshot.mode === "local";
    if(!local)fetch("api/settings").then(r=>r.json()).then(data=>{
      const f=body.querySelector('[data-editor="settings"]');
      if(!f||data.error)return;
      f.elements.email.value=data.email;
      f.elements.endpoint.value=data.endpoint;
      f.querySelector("button").disabled=false;
    }).catch(()=>status("Não foi possível consultar o acesso.",true));
    const show = view === "products" ? productEditor(selectedItem()) : view === "combo" ? comboEditor() : view === "categories" ? categoryEditor() : storeEditor();
    document.querySelector("#admin-brand").textContent = draft.store.name;
    document.querySelector("#admin-brand-logo").src = draft.store.logo;
    document.querySelector("#admin-visit").href = local ? "index.html?prever=1" : "index.html";
    body.innerHTML = `
      <div class="admin-metrics">
        <div><strong>${draft.products.length}</strong><span>Peças cadastradas</span></div>
        <div><strong>${draft.products.filter(item => item.visible).length}</strong><span>Peças na vitrine</span></div>
        <div><strong>${draft.products.filter(item => item.stock === 0).length}</strong><span>Peças sem estoque</span></div>
      </div>
      <div class="admin-publish">
        <p class="admin-note">${local ? "No GitHub Pages, salve as alterações, baixe o catálogo e publique o arquivo na pasta site do repositório." : "As alterações salvas atualizam a vitrine online."}</p>
        ${local ? '<button class="button button-outline" type="button" data-export>Baixar catálogo salvo</button>' : ""}
      </div>
      ${local?"":`<details><summary>Operação • Acesso do lojista e Google Sheets</summary>
      <form class="admin-fields" data-editor="settings"><a href="vendas.html">Abrir painel de vendas ↗</a>
      <label>E-mail do lojista<input type="email" name="email"></label>
      <small>O lojista também precisa ter acesso ao site. Deixe vazio para revogar o acesso às vendas.</small>
      <label>Aplicativo do Google Sheets<input type="url" name="endpoint" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <label>Chave de integração<input type="password" autocomplete="off" name="token" placeholder="Deixe em branco para manter a atual"></label>
      <button class="button button-outline" disabled>Salvar acesso e integração</button></form></details>`}
      <div class="admin-tabs" aria-label="Seções do painel">
        ${tabs.map(([id, title]) => `<button class="filter" type="button" data-admin-tab="${id}" aria-pressed="${pressed(view === id)}">${title}</button>`).join("")}
      </div>
      ${show}`;
    status(message);
  }

  async function start() {
    await shop.ready;
    snapshot = shop.snapshot(true);
    draft = structuredClone(snapshot.catalog);
    selected = draft.products[0]?.id || "";
    render();
  }

  async function save(next, message, videoItem) {
    const controls = [...body.querySelectorAll("button, input, select, textarea")].filter(element => !element.disabled);
    controls.forEach(control => { control.disabled = true; });
    busy = true;
    status("Salvando alterações…");
    try {
      if (videoItem && pendingVideo && snapshot.mode === "online") {
        status("Enviando o vídeo da peça…");
        videoItem.video = await shop.uploadVideo(pendingVideo.file, pendingVideo.type);
        const field = body.querySelector('[name="video"]');
        if (field) field.value = videoItem.video;
        clearVideo();
      }
      snapshot = await shop.publish(next, snapshot.revision);
      draft = structuredClone(snapshot.catalog);
      if (!draft.products.some(item => item.id === selected)) selected = draft.products[0]?.id || "";
      render(message);
      return true;
    } catch (error) {
      status(error.message || "Não foi possível salvar.", true);
      return false;
    } finally {
      controls.forEach(control => { control.disabled = false; });
      busy = false;
    }
  }

  function makeId() {
    if (typeof crypto.randomUUID === "function") return `peca-${crypto.randomUUID()}`;
    return `peca-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function chooseImage(form) {
    return uploads.get("product") || form.get("url").trim() || form.get("stock") || selectedItem().image;
  }

  async function fileImage(file) {
    if (!file || file.size > 15_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new Error("Escolha uma imagem JPG, PNG ou WebP com até 15 MB.");
    }
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const ratio = Math.min(1, 650 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", .77);
    } catch {
      throw new Error("O navegador não conseguiu abrir essa foto.");
    } finally {
      bitmap?.close();
    }
  }

  function clearVideo() {
    if (pendingVideo) URL.revokeObjectURL(pendingVideo.preview);
    pendingVideo = null;
  }

  function chooseVideo(input) {
    const form = input.form;
    const player = form.querySelector(".admin-video-preview");
    const downloader = form.querySelector("[data-download-video]");
    clearVideo();
    downloader.hidden = true;
    if (input.name === "video") {
      form.elements.videoFile.value = "";
      try {
        const source = Z.validateVideo(input.value);
        player.hidden = !source;
        if (source) player.src = source;
        else player.removeAttribute("src");
      } catch (error) {
        status(error.message, true);
      }
      return;
    }
    const file = input.files[0];
    if (!file) return;
    const ext = file.name.split(".").at(-1).toLowerCase();
    if (!["mp4", "webm"].includes(ext) || file.size > 24_000_000 || !file.size) {
      input.value = "";
      status("Escolha um vídeo MP4 ou WebM de até 24 MB.", true);
      return;
    }
    const preview = URL.createObjectURL(file);
    pendingVideo = { file, type: `video/${ext}`, name: `video-${makeId().replace(/^peca-/, "")}.${ext}`, preview, downloaded: false };
    player.src = preview;
    player.hidden = false;
    if (snapshot.mode === "local") {
      form.elements.video.value = `assets/videos/${pendingVideo.name}`;
      downloader.hidden = false;
      status("Baixe o vídeo para adicioná-lo à pasta site/assets/videos no GitHub.");
    } else {
      form.elements.video.value = "";
      status("O vídeo será enviado ao salvar a peça.");
    }
  }

  body.addEventListener("click", event => {
    const action = event.target.closest("button");
    if (!action || busy) return;
    if (action.hasAttribute("data-download-video") && pendingVideo) {
      const link = document.createElement("a");
      link.href = pendingVideo.preview;
      link.download = pendingVideo.name;
      link.click();
      pendingVideo.downloaded = true;
      status("Vídeo baixado. Envie-o à pasta site/assets/videos e publique o catálogo salvo.");
      return;
    }
    if (action.hasAttribute("data-export")) {
      const saved = Z.validate(draft);
      const file = new Blob([JSON.stringify(saved, null, 2) + "\n"], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "catalogo-publico.json";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status("Catálogo baixado. Publique o arquivo catalogo-publico.json na pasta site para atualizar a vitrine.");
      return;
    }
    if (action.dataset.adminTab) {
      view = action.dataset.adminTab;
      render();
      body.querySelector(`[data-admin-tab="${view}"]`)?.focus();
    }
    if (action.dataset.adminProduct !== undefined) {
      selected = action.dataset.adminProduct;
      render();
      [...body.querySelectorAll("[data-admin-product]")].find(button => button.dataset.adminProduct === selected)?.focus();
    }
    if (action.hasAttribute("data-new")) {
      selected = "";
      render();
      body.querySelector('[name="name"]')?.focus();
    }
    if (action.hasAttribute("data-remove") && selected) {
      const item = selectedItem();
      if (!confirm(`Excluir “${item.name}” do catálogo?`)) return;
      const next = structuredClone(draft);
      next.products = next.products.filter(product => product.id !== item.id);
      next.combo.products = next.combo.products.filter(id => id !== item.id);
      save(next, "Peça excluída.");
    }
  });

  body.addEventListener("change", async event => {
    const input = event.target;
    if (["video", "videoFile"].includes(input.name)) {
      chooseVideo(input);
      return;
    }
    const fieldset = input.closest("[data-store-image]");
    const key = fieldset?.dataset.storeImage || "product";
    const fields = fieldset ? { stock: `${key}-asset`, url: `${key}-url`, upload: `${key}-upload` } :
      { stock: "stock", url: "url", upload: "upload" };
    if (!Object.values(fields).includes(input.name)) return;
    const editor = input.form;
    const options = editor.elements[fields.stock];
    const url = editor.elements[fields.url];
    const upload = editor.elements[fields.upload];
    if (input.name === fields.stock) {
      uploads.delete(key);
      url.value = "";
      upload.value = "";
    }
    if (input.name === fields.url) {
      uploads.delete(key);
      upload.value = "";
      if (input.value.trim()) options.value = "";
    }
    if (input.name === fields.upload && input.files.length) {
      const submit = editor.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const file = input.files[0];
        const processed = await fileImage(file);
        if (!editor.isConnected || input.files[0] !== file) return;
        uploads.set(key, processed);
        url.value = "";
        options.value = "";
        status("Imagem pronta para salvar.");
      } catch (error) {
        if (!editor.isConnected) return;
        uploads.delete(key);
        upload.value = "";
        status(error.message, true);
      } finally { submit.disabled = false; }
    }
    const prior = fieldset ? draft.store[key] : selectedItem().image;
    const image = uploads.get(key) || url.value.trim() || (options.value === "@auto" ? Z.defaults.logo : options.value) || prior;
    if (/^(assets\/|https:\/\/|data:image\/)/.test(image)) (fieldset || editor).querySelector(".admin-thumb").src = image;
  });

  function storeFrom(form) {
    const store = { ...draft.store };
    for (const [key, stored] of Object.entries(store)) {
      const field = form.get(key);
      if (key === "intro") store.intro = form.has(key);
      else if (field !== null) store[key] = field;
      else if (form.has(`${key}-asset`)) {
        const asset = form.get(`${key}-asset`);
        const url = form.get(`${key}-url`).trim();
        store[key] = uploads.get(key) || url || (asset === "@auto" ? "" : asset || stored);
      }
    }
    return store;
  }

  body.addEventListener("submit", async event => {
    const editor = event.target.dataset.editor;
    if (!editor) return;
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.target);
    const next = structuredClone(draft);
    try {
      if(editor==="settings"){
        const response=await fetch("api/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(form))});
        const result=await response.json();
        if(!response.ok)throw Error(result.error);
        event.target.elements.token.value="";
        status("Acesso salvo. Confira a sincronização no painel de vendas.");
        return;
      }
      if (editor === "store") {
        next.store = storeFrom(form);
        await save(next, snapshot.mode === "online"
          ? "Configurações publicadas na vitrine."
          : "Rascunho salvo. Baixe e publique o catálogo para atualizar a vitrine.");
        return;
      }
      if (editor === "category") {
        for (const product of next.products) {
          if (product.category === form.get("original")) product.category = form.get("rename");
        }
        await save(next, "Categoria atualizada.");
        return;
      }
      if (editor === "combo") {
        next.coupons=form.get("coupons").trim().split(/\n/).filter(Boolean).map(line=>{
          const [code,n,...extra]=line.trim().toUpperCase().split(/\s+/);
          return {code,percent:extra.length?0:Number(n)};
        });
        next.combo = {
          enabled: form.has("enabled"), unit: Z.parseMoney(form.get("unit")), pair: Z.parseMoney(form.get("pair")),
          products: form.getAll("participant")
        };
        await save(next, "Promoção atualizada.");
        return;
      }
      if (pendingVideo && snapshot.mode === "local" && !pendingVideo.downloaded) {
        throw new Error("Baixe o vídeo antes de salvar. Depois, envie o arquivo ao GitHub.");
      }
      const item = {
        id: selected || makeId(), name: form.get("name"), category: form.get("category"),
        price: Z.parseMoney(form.get("price")), sale: Z.parseMoney(form.get("sale")),
        description: form.get("description"), image: chooseImage(form), video: Z.validateVideo(form.get("video")), visible: form.has("visible"),
        colors:form.get("colors").split(",").map(c=>c.trim()).filter(Boolean),
        gallery:[...(selectedItem().gallery||[]).filter((_,i)=>!form.getAll("removePic").includes(String(i))),...await Promise.all(form.getAll("gallery").filter(f=>f.size).map(fileImage))],
        grade:Object.fromEntries(["P","M","G","GG"].map(k=>[k,form.get("qty"+k)])),
        stock: Z.stockValue(form.get("quantity")), showStock: form.has("showStock")
      };
      const index = next.products.findIndex(product => product.id === item.id);
      if (index >= 0) next.products.splice(index, 1);
      next.products.splice(Number(form.get("position")) - 1, 0, item);
      Z.validate(next);
      const previous = selected;
      selected = item.id;
      if (!await save(next, "Peça salva.", item)) selected = previous;
    } catch (error) {
      status(error.message, true);
    }
  });

  start();
})();
