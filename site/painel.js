"use strict";

(() => {
  const Z = Zero71;
  const shop = ZeroShop;
  const dialog = document.querySelector("#admin-dialog");
  const body = document.querySelector("#admin-body");
  let view = "products";
  let selected = "";
  let draft;
  let snapshot;
  let opener;
  let busy = false;
  let uploadedImage = "";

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
    const list = draft.products.map(item => `<button type="button" data-admin-product="${esc(item.id)}" aria-pressed="${pressed(item.id === selected)}">
      <img src="${esc(item.image)}" alt="" loading="lazy"><span><strong>${esc(item.name)}</strong><small>${item.visible ? offerValue(item, draft) : "Oculta na vitrine"}</small></span>
    </button>`).join("");
    return `<div class="admin-layout">
      <aside class="admin-sidebar" aria-label="Peças cadastradas">
        <button class="button button-outline" type="button" data-new>${shop.icon("plus")} Nova peça</button>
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
        <p class="admin-note">Deixe ambos os preços vazios para exibir “Sob consulta”. O preço do combo é definido na aba de promoções.</p>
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
    const output = body.querySelector(".admin-status");
    if (!output) return;
    output.textContent = text;
    output.dataset.error = String(error);
  }

  function selectedItem() {
    return draft.products.find(item => item.id === selected) ||
      { id: "", name: "", category: "", price: null, sale: null, description: "", image: "", visible: true };
  }

  function render(message = "") {
    uploadedImage = "";
    if (!snapshot.adminAllowed) {
      const localError = snapshot.mode === "unavailable";
      body.innerHTML = `<p class="empty-state">${localError ? "O painel não conseguiu carregar o catálogo. Reabra para tentar novamente." : "O painel está disponível para o responsável pela loja."}</p>`;
      return;
    }
    body.innerHTML = `
      <p class="admin-note">${snapshot.mode === "local" ? "Modo local. As alterações ficam neste navegador." : "As alterações salvas atualizam a vitrine online."}</p>
      <div class="admin-tabs" aria-label="Seções do painel">
        <button class="filter" type="button" data-admin-tab="products" aria-pressed="${pressed(view === "products")}">Peças e preços</button>
        <button class="filter" type="button" data-admin-tab="combo" aria-pressed="${pressed(view === "combo")}">Promoção de combo</button>
      </div>
      ${view === "products" ? productEditor(selectedItem()) : comboEditor()}
      <p class="admin-status" role="status"></p>`;
    status(message);
  }

  async function openPanel(trigger) {
    if (dialog.open) return;
    opener = trigger;
    body.innerHTML = '<p>Carregando o catálogo…</p>';
    dialog.showModal();
    await shop.ready;
    if (shop.snapshot().mode === "online" || shop.snapshot().mode === "unavailable") await shop.refresh();
    if (!dialog.open) return;
    snapshot = shop.snapshot();
    draft = structuredClone(snapshot.catalog);
    selected = draft.products[0]?.id || "";
    view = "products";
    render();
  }

  async function save(next, message) {
    const controls = [...body.querySelectorAll("button, input, select, textarea")].filter(element => !element.disabled);
    controls.forEach(control => { control.disabled = true; });
    busy = true;
    status("Salvando na vitrine…");
    try {
      const result = await shop.publish(next, snapshot.revision);
      snapshot = { ...snapshot, ...result };
      draft = structuredClone(snapshot.catalog);
      if (dialog.open) render(message);
    } catch (error) {
      if (dialog.open) status(error.message || "Não foi possível salvar.", true);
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
    return uploadedImage || form.get("url").trim() || form.get("stock") || selectedItem().image;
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

  document.addEventListener("click", event => {
    const link = event.target.closest("[data-admin-link]");
    if (!link) return;
    event.preventDefault();
    openPanel(link);
  });

  body.addEventListener("click", event => {
    const action = event.target.closest("button");
    if (!action || busy) return;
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
      save(next, "Peça excluída.").then(() => {
        if (!draft.products.some(product => product.id === selected)) {
          selected = draft.products[0]?.id || "";
          if (dialog.open) render("Peça excluída.");
        }
      });
    }
  });

  body.addEventListener("change", async event => {
    const input = event.target;
    if (!["stock", "url", "upload"].includes(input.name)) return;
    const editor = input.form;
    if (input.name === "stock") {
      uploadedImage = "";
      editor.elements.url.value = "";
      editor.elements.upload.value = "";
    }
    if (input.name === "url") {
      uploadedImage = "";
      editor.elements.upload.value = "";
      if (input.value.trim()) editor.elements.stock.value = "";
    }
    if (input.name === "upload" && input.files.length) {
      const submit = editor.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const processed = await fileImage(input.files[0]);
        if (!editor.isConnected) return;
        uploadedImage = processed;
        editor.elements.url.value = "";
        editor.elements.stock.value = "";
        status("Foto pronta para salvar.");
      } catch (error) {
        if (!editor.isConnected) return;
        uploadedImage = "";
        input.value = "";
        status(error.message, true);
      } finally { submit.disabled = false; }
    }
    const image = uploadedImage || editor.elements.url.value.trim() || editor.elements.stock.value || selectedItem().image;
    if (image.startsWith("assets/") || image.startsWith("https://") || image.startsWith("data:image/")) {
      editor.querySelector(".admin-thumb").src = image;
    }
  });

  body.addEventListener("submit", async event => {
    const editor = event.target.dataset.editor;
    if (!editor) return;
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.target);
    const next = structuredClone(draft);
    try {
      if (editor === "combo") {
        next.combo = {
          enabled: form.has("enabled"), unit: Z.parseMoney(form.get("unit")), pair: Z.parseMoney(form.get("pair")),
          products: form.getAll("participant")
        };
        await save(next, "Promoção atualizada.");
        return;
      }
      const item = {
        id: selected || makeId(), name: form.get("name"), category: form.get("category"),
        price: Z.parseMoney(form.get("price")), sale: Z.parseMoney(form.get("sale")),
        description: form.get("description"), image: chooseImage(form), visible: form.has("visible")
      };
      const index = next.products.findIndex(product => product.id === item.id);
      if (index < 0) next.products.unshift(item);
      else next.products[index] = item;
      Z.validate(next);
      const previous = selected;
      selected = item.id;
      await save(next, "Peça salva na vitrine.");
      if (!draft.products.some(product => product.id === item.id)) selected = previous;
    } catch (error) {
      status(error.message, true);
    }
  });

  dialog.addEventListener("close", () => {
    if (opener?.isConnected) opener.focus();
    const url = new URL(location.href);
    if (url.searchParams.has("painel") && url.protocol !== "file:") {
      url.searchParams.delete("painel");
      history.replaceState(null, "", url);
    }
  });

  if (new URLSearchParams(location.search).get("painel") === "1") openPanel(document.querySelector("[data-admin-link]"));
})();
