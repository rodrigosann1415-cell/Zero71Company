"use strict";

(() => {
  const Z = Zero71;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const dialog = $("#dialog");
  const content = $("#dialog-body");
  const products = $("#products");
  const filters = $("#filters");
  const live = $("#results-status");
  const dataSource = ZeroData;
  const sizes = ["P", "M", "G", "GG"];
  let catalog = Z.seed, receipt, lastKey, lastBody, sending=false;
  let toastTimer;
  let restoredOrder = null;
  let category = "";
  let displayedPanel = "";
  let activeProductId;
  let trigger;
  let pendingCategory = null;
  let filterAnimation;
  let generation = 0;

  const asArray = value => Array.isArray(value) ? value : [];
  const favorites = new Set(asArray(Z.readLocal(Z.keys.favorites)));
  let bag = asArray(Z.readLocal(Z.keys.bag)).filter(item =>
    item && typeof item.id === "string" && typeof item.size === "string" &&
    Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99
  );

  const visible = () => catalog.products.filter(product => product.visible);
  const getProduct = id => visible().find(product => product.id === id);
  const getFilters = () => [
    ["", "Todos"],
    ...new Set(visible().map(product => product.category))
  ].map(value => Array.isArray(value) ? value : [value, value]).concat(
    visible().some(product => product.sale !== null) ? [["@ofertas", "Ofertas"]] : [],
    catalog.combo.enabled ? [["@combo", "Combo"]] : []
  );

  function matchesCategory(product, selection) {
    if (!selection) return true;
    if (selection === "@ofertas") return product.sale !== null;
    if (selection === "@combo") return Z.inCombo(product, catalog);
    return product.category === selection;
  }

  function photo(product, extra = "", lazy = true) {
    return `<img src="${Z.escape(product.image)}" alt="${Z.escape(product.name)}" ${Z.assetAttributes} ${extra} ${lazy ? 'loading="lazy"' : ""}>`;
  }

  function pricing(product) {
    const current = Z.itemPrice(product, catalog);
    if (current === null) return '<span class="price-line">Sob consulta</span>';
    const offer = product.sale !== null;
    const old = offer ? `<del>${Z.value(product.price)}</del>` : "";
    return `<span class="price-line ${offer ? "price-sale" : ""}">${old}<b>${Z.value(current)}</b></span>`;
  }

  function stockLabel(product) {
    if (!product.showStock || product.stock === null) return "";
    if (product.stock === 0) return '<span class="stock-label stock-empty">Indisponível</span>';
    return `<span class="stock-label"><span class="stock-dot"></span>${product.stock} ${product.stock === 1 ? "unidade disponível" : "unidades disponíveis"}</span>`;
  }

  function card(product) {
    const id = Z.escape(product.id);
    const name = Z.escape(product.name);
    const combo = Z.inCombo(product, catalog);
    const label = product.sale !== null ? `-${Math.round(100 * (product.price - product.sale) / product.price)}%` : combo ? "Combo" : product.category;
    return `<article class="product-card glass">
      <button class="product-trigger" type="button" data-product="${id}" aria-label="Ver detalhes: ${name}">
        <span class="product-media">${photo(product)}<span class="product-tag ${product.sale !== null || combo ? "is-offer" : ""}">${Z.escape(label)}</span></span>
        ${product.video ? `<span class="product-video-mark" aria-label="Com vídeo">${icon("play")} Vídeo</span>` : ""}
        <span class="product-info"><span><small>${Z.escape(product.category)}</small><strong>${name}</strong>${pricing(product)}${stockLabel(product)}</span><span class="product-plus">${icon("plus")}</span></span>
      </button>
      <button class="icon-button favorite-button" type="button" data-favorite="${id}" aria-label="Favoritar ${name}" aria-pressed="${favorites.has(product.id)}">${icon("heart")}</button>
    </article>`;
  }

  const empty = message => `<p class="empty-state">${message}</p>`;
  const cards = (list, fallback) => list.length ? list.map(card).join("") : empty(fallback);

  function logo(image) {
    image.src = catalog.store.logo;
    image.toggleAttribute("data-default-logo", catalog.store.logo === Z.defaults.logo);
  }

  function renderBrand() {
    const store = catalog.store;
    const [first, ...rest] = store.name.split(/\s+/);
    $$("[data-store-logo]").forEach(logo);
    $$("[data-brand-primary]").forEach(element => { element.textContent = first; });
    $$("[data-brand-secondary]").forEach(element => { element.textContent = rest.join(" "); });
    $$("[data-brand-link]").forEach(element => element.setAttribute("aria-label", `${store.name}, início`));
    $$("[data-store-instagram]").forEach(element => {
      element.hidden = !store.instagram;
      if (store.instagram) element.href = store.instagram;
    });
    $$("[data-store-whatsapp]").forEach(element => {
      element.hidden = !store.whatsapp;
      if (store.whatsapp) element.href = `https://wa.me/${store.whatsapp}`;
    });
    const copy = {
      "#hero-kicker": store.kicker, "#hero-top": store.heroTop, "#hero-bottom": store.heroBottom,
      "#offers-title": store.offersTitle, "#catalog-title": store.catalogTitle,
      "#editorial-top": store.editorialTop, "#editorial-bottom": store.editorialBottom,
      "#editorial-text": store.editorialText, "#store-footer": store.footer,
      "#editorial-handle": store.instagram ? `@${new URL(store.instagram).pathname.split("/").filter(Boolean)[0] || store.name}` : store.name
    };
    Object.entries(copy).forEach(([selector, text]) => { $(selector).textContent = text; });
    $(".hero-kicker").hidden = !store.kicker;
    $("#hero-back-photo").src = store.heroBack;
    $("#editorial-photo").src = store.editorialPhoto;
    $("#editorial-detail").src = store.editorialDetail;
    $("#editorial-photo").alt = `Foto de ${store.name}`;
    $("#editorial-detail").alt = `Detalhe de ${store.name}`;
    document.title = store.name;
    $('link[rel="icon"]').href = store.logo;
    const style = document.documentElement.style;
    style.setProperty("--accent", store.accent);
    const [r, g, b] = store.accent.match(/[0-9a-f]{2}/g).map(hex => parseInt(hex, 16) / 255)
      .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    style.setProperty("--accent-ink", .2126 * r + .7152 * g + .0722 * b > .19 ? "#10130f" : "#fff");
    setTheme(Z.readLocal(Z.keys.theme, store.theme), false);
  }

  const intro = $("#brand-intro");
  // Libera a vitrine mesmo se o catálogo ou a imagem demorarem demais.
  intro.addEventListener("animationend", event => {
    if (event.target === intro) intro.hidden = true;
  });

  function runIntro() {
    if (intro.hidden || !catalog.store.intro || reducedMotion.matches) {
      intro.hidden = true;
      return;
    }
    const image = $("img", intro);
    const start = () => {
      if (intro.hidden || !image.naturalWidth) {
        intro.hidden = true;
        return;
      }
      intro.classList.add("playing");
    };
    if (image.complete) start();
    else {
      image.addEventListener("load", start, { once: true });
      image.addEventListener("error", start, { once: true });
    }
  }

  function showToast(name) {
    const toast = $("#bag-toast");
    clearTimeout(toastTimer);
    $("#bag-toast-name").textContent = name;
    $("#bag-announcement").textContent = "";
    requestAnimationFrame(() => { $("#bag-announcement").textContent = `${name} adicionada à sacola.`; });
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
  }

  function renderHero() {
    const featured = Z.featuredProduct(catalog);
    $("#hero-photo").src = catalog.store.heroPhoto || featured?.image || catalog.store.heroBack;
    if (!featured) {
      $("#hero-price").innerHTML = "";
      return;
    }
    $("#hero-caption").textContent = featured.name;
    const current = Z.itemPrice(featured, catalog);
    const sale = featured.sale !== null;
    $("#hero-price").innerHTML = current === null ? "" :
      `<span>${sale ? "Oferta em destaque" : "Peça em destaque"}</span><strong>${Z.value(current)}</strong>${sale ? `<del>${Z.value(featured.price)}</del>` : ""}`;
    const saleButton = $('.hero-buttons [data-catalog="@ofertas"]');
    saleButton.hidden = !visible().some(product => product.sale !== null);
  }

  function renderOffers() {
    const promo = visible().find(product => product.sale !== null);
    const combo = catalog.combo;
    let html = "";
    if (promo) html += `<article class="offer-card glass highlight">
      <div><p class="eyebrow">${icon("tag")} Oferta individual</p><h3>De ${Z.value(promo.price)} por ${Z.value(promo.sale)}</h3>
      <p>Nas peças sinalizadas com esta oferta.</p></div>
      <a class="button button-accent" href="#catalogo" data-catalog="@ofertas">Ver peças em promoção</a>
    </article>`;
    if (combo.enabled) html += `<article class="offer-card glass">
      <div><p class="eyebrow">${icon("bag")} Promoção em quantidade</p>
      <h3>1 peça ${Z.value(combo.unit)} · 2 por ${Z.value(combo.pair)}</h3>
      <p>O desconto é aplicado na sacola para cada par de peças participantes.</p></div>
      <a class="button button-outline" href="#catalogo" data-catalog="@combo">Ver peças do combo</a>
    </article>`;
    $("#ofertas").hidden = !html;
    $('.desktop-nav a[href="#ofertas"]').hidden = !html;
    $("#offer-grid").innerHTML = html;
  }

  function renderFilters() {
    filters.innerHTML = getFilters().map(([id, label]) =>
      `<button class="filter" type="button" data-filter="${Z.escape(id)}" aria-pressed="${category === id}">${Z.escape(label)}</button>`
    ).join("");
  }

  function renderCatalog() {
    const chosen = visible().filter(product => matchesCategory(product, category));
    products.innerHTML = cards(chosen, "Nenhuma peça nesta categoria.");
    live.textContent = `${chosen.length} ${chosen.length === 1 ? "peça exibida" : "peças exibidas"}.`;
  }

  async function switchCategory(next, focus = false, scroll = false) {
    if (!getFilters().some(([id]) => id === next)) next = "";
    const turn = ++generation;
    filterAnimation?.cancel();
    products.inert = false;
    const changed = next !== category;
    category = next;
    $$(".filter", filters).forEach(button => button.setAttribute("aria-pressed", String(button.dataset.filter === next)));
    if (scroll) $("#catalogo").scrollIntoView({ block: "start" });
    if (focus) $$(".filter", filters).find(button => button.dataset.filter === next)?.focus({ preventScroll: true });
    if (changed && !reducedMotion.matches) {
      products.inert = true;
      filterAnimation = products.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: .04, transform: "translateY(-7px)" }], { duration: 140, fill: "both" });
      try { await filterAnimation.finished; } catch { return; }
    }
    if (turn !== generation) return;
    filterAnimation?.cancel();
    products.inert = false;
    renderCatalog();
    if (changed && !reducedMotion.matches) {
      filterAnimation = products.animate([{ opacity: 0, transform: "translateY(13px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 360, easing: "cubic-bezier(.22,.68,.18,1)" });
    }
  }

  function bagCount() {
    const count = Z.quote(bag, catalog).rows.reduce((sum, item) => sum + item.quantity, 0);
    $$("[data-bag-count]").forEach(badge => {
      badge.hidden = !count;
      badge.textContent = count > 99 ? "99+" : count;
      badge.setAttribute("aria-hidden", "true");
    });
    $$('.header-bag, .bottom-nav [data-panel="bag"]').forEach(button =>
      button.setAttribute("aria-label", count ? `Sacola, ${count} ${count === 1 ? "item" : "itens"}` : "Sacola"));
  }

  function applyCatalog(next) {
    generation += 1;
    filterAnimation?.cancel();
    products.inert = false;
    catalog = next;
    renderBrand();
    if (!getFilters().some(([id]) => id === category)) category = "";
    renderHero();
    renderOffers();
    renderFilters();
    renderCatalog();
    bagCount();
  }

  function renderSearch(query) {
    const term = Z.normalize(query.trim());
    const found = visible().filter(product =>
      Z.normalize(`${product.name} ${product.category} ${product.description}`).includes(term)
    );
    $("#search-results", content).innerHTML = cards(found, "Nenhuma peça encontrada.");
    $("#search-status", content).textContent = `${found.length} ${found.length === 1 ? "resultado" : "resultados"}.`;
  }

  function renderCategories() {
    return `<div class="category-list">${getFilters().map(([id, label], index) => {
      const count = visible().filter(product => matchesCategory(product, id)).length;
      return `<button type="button" data-category="${Z.escape(id)}" aria-pressed="${id === category}" style="--order:${index}"><span>${Z.escape(label)}</span><small>${count} ${count === 1 ? "peça" : "peças"}</small></button>`;
    }).join("")}</div>`;
  }

  function detail(product) {
    const promo = Z.inCombo(product, catalog)
      ? `<p class="discount-line">Combo: 1 peça ${Z.value(catalog.combo.unit)} · 2 por ${Z.value(catalog.combo.pair)}</p>`
      : "";
    const atLimit = Z.stockRemaining(product, bag) <= 0;
    const video = product.video ? `<details class="product-video"><summary>${icon("play")} Vídeo da peça</summary>
      <video preload="none" controls playsinline poster="${Z.escape(product.image)}" src="${Z.escape(product.video)}" aria-label="Vídeo de ${Z.escape(product.name)}"></video></details>` : "";
    return `<button type="button" class="zoom" aria-label="Ampliar ou reduzir foto">${photo(product, 'class="dialog-photo"', false)}</button>
      ${product.gallery?.length?`<div class="variants">${[product.image,...product.gallery].map(src=>`<button type="button" data-thumb="${Z.escape(src)}"><img src="${Z.escape(src)}" width="52" height="62" alt="Ver foto"></button>`).join("")}</div>`:""}${video}${pricing(product)}${promo}${stockLabel(product)}
      <p class="dialog-copy">${Z.escape(product.description)}</p>
      ${atLimit ? '<p class="dialog-copy">Esta peça está indisponível para adicionar à sacola.</p>' : `
      <form class="detail-form" data-add>
        <strong>Tamanho desejado</strong><div class="variants">${sizes.map(size=>`<label><input type="radio" required name="size" value="${size}" ${Z.stockRemaining(product,bag,size)<=0?"disabled":""}><span>${size}${product.grade&&product.showStock?" · "+product.grade[size]:""}</span></label>`).join("")}</div>
        ${product.colors?.length?`<strong>Cor</strong><div class="variants">${product.colors.map(color=>`<label><input type="radio" required name="color" value="${Z.escape(color)}"><span>${Z.escape(color)}</span></label>`).join("")}</div>`:""}
        <button type="submit" class="button button-accent">${icon("bag")} Adicionar à sacola</button>
      </form>`}
      <button type="button" class="button button-outline" data-panel="bag">Ver sacola</button>`;
  }

  function totals(quote) {
    return `${quote.discount ? `<p class="discount-line"><span>Desconto do combo</span><strong>− ${Z.value(quote.discount)}</strong></p>` : ""}
      ${quote.total ? `<p class="bag-total"><span>${quote.unpricedQuantity ? "Subtotal dos itens com preço" : "Total dos produtos"}</span><strong>${Z.value(quote.total)}</strong></p>` : ""}
      ${quote.unpricedQuantity ? '<p class="dialog-copy">Itens sob consulta ficam fora do subtotal.</p>' : ""}`;
  }

  function renderBag() {
    const quote = Z.quote(bag, catalog);
    if (!quote.rows.length) return empty("Sua sacola está vazia. Adicione as peças que você quer consultar.");
    const rows = quote.rows.map(row => {
      const line = bag.findIndex(item => item.id === row.id && item.size === row.size && item.color === row.color);
      const label = Z.escape(row.product.name);
      return `<div class="bag-row">
        ${photo(row.product)}
        <div><strong>${label}</strong><small>${sizes.includes(row.size)?Z.escape(row.size):`<select data-fix="${line}" aria-label="Escolher tamanho"><option value="">Escolha o tamanho</option>${sizes.map(k=>`<option ${Z.stockRemaining(row.product,bag,k)<=0?"disabled":""}>${k}</option>`).join("")}</select>`} ${Z.escape(row.color||"")}</small><small>${row.unit === null ? "Sob consulta" : `${Z.value(row.unit)} por unidade`}</small></div>
        <div class="quantity">
          <button class="icon-button" type="button" data-line="${line}" data-quantity="-1" aria-label="Diminuir quantidade de ${label}">${icon("minus")}</button><strong>${row.quantity}</strong>
          <button class="icon-button" type="button" data-line="${line}" data-quantity="1" aria-label="Aumentar quantidade de ${label}" ${row.quantity >= 99 || Z.stockRemaining(row.product, bag,row.size) <= 0 ? "disabled" : ""}>${icon("plus")}</button>
        </div>
      </div>`;
    });
    const canCheckout = !quote.stockConflicts.length && quote.rows.every(row=>sizes.includes(row.size));
    return `${rows.join("")}<div class="bag-summary">
      ${totals(quote)}
      ${!canCheckout ? '<p class="checkout-alert">Confira os tamanhos e o estoque. Para mudar de cor, retire a peça e adicione novamente.</p>' : ""}
      ${quote.stockConflicts.length ? `<p class="dialog-copy">${Z.escape([...new Set(quote.stockConflicts.map(row => row.product.name))].join(", "))}</p>` : ""}
      <button class="button button-accent" type="button" data-panel="checkout" ${canCheckout ? "" : "disabled"}>Continuar para identificação</button>
    </div>`;
  }

  function renderCheckout() {
    const quote = Z.quote(bag, catalog);
    if (!quote.rows.length || quote.stockConflicts.length) return empty("Revise os itens da sacola antes de prosseguir.");
    const summary = quote.rows.map(row => `<li>${photo(row.product, "", false)}
      <div><strong>${Z.escape(row.product.name)}</strong><small>${row.quantity} × ${Z.escape([row.size,row.color].filter(Boolean).join(" · ") || "Tamanho a confirmar")}</small></div>
      <b>${row.unit === null ? "Sob consulta" : Z.value(row.unit * row.quantity)}</b></li>`).join("");
    return `<ul class="checkout-list">${summary}</ul><div class="bag-summary checkout-summary">
       <form data-order class="admin-fields">
        <label>Nome<input name="name" autocomplete="name" required minlength="2" maxlength="80"></label>
        <label>WhatsApp com DDD<input name="phone" type="tel" autocomplete="tel-national" required placeholder="(71) 99999-9999"></label>
        <label>Cupom de desconto (opcional)<input name="coupon" maxlength="24"></label>
        <div data-total>${totals(quote)}</div>
        <small>Usamos seus dados para registrar e atender o pedido. A loja confirma o pagamento depois.</small>
        <button class="button button-accent" type="submit">Finalizar compra</button></form>
       <button class="button button-outline" type="button" data-panel="bag">Voltar à sacola</button>
    </div>`;
  }

  function renderThanks(quote) {
    if (!quote.rows.length || quote.stockConflicts.length) return renderBag();
    const store = catalog.store;
    const message = `Pedido ${quote.ref} • ${quote.customer}\n\n` + Z.orderMessage(quote, store);
    const encoded = encodeURIComponent(message);
    const long = encoded.length > 6200;
    const short = `Olá! Meu pedido é ${quote.ref}. Sou ${quote.customer}. Podem confirmar a disponibilidade e o pagamento?`;
    const url = `https://wa.me/${store.whatsapp}?text=${long ? encodeURIComponent(short) : encoded}`;
    const contact = store.whatsapp
      ? `<a class="button button-accent checkout-primary" href="${Z.escape(url)}" target="_blank" rel="noopener noreferrer" data-open-order>${icon("whatsapp")} Abrir WhatsApp</a>`
      : `<button class="button button-accent" type="button" disabled>${icon("whatsapp")} Abrir WhatsApp</button>`;
    return `<div class="thanks-mark"><img src="${Z.escape(store.logo)}" alt="Logo de ${Z.escape(store.name)}" width="150" height="150" ${store.logo === Z.defaults.logo ? "data-default-logo" : ""}></div>
      <div class="thanks-copy"><small>Pedido ${quote.ref}</small><h3>${Z.escape(store.thanksTitle)}</h3><p class="dialog-copy">${Z.escape(store.thanksText)}</p></div>
      <div class="thanks-actions">
        ${!store.whatsapp ? '<p class="dialog-copy">WhatsApp da loja indisponível.</p>' : ""}
        ${contact}
        <button class="button button-outline" type="button" data-panel="bag">Voltar à sacola</button>
        <button class="button button-outline" type="button" data-close-order>Continuar comprando</button>
      </div>`;
  }

  // Monta uma única imagem, na mesma ordem dos itens da mensagem.
  async function preparePhoto(quote) {
    const open = $("[data-open-order]", content);
    if (!open || !navigator.clipboard?.write || !window.ClipboardItem) return;
    const canvas = document.createElement("canvas");
    const columns = Math.min(2, quote.rows.length);
    const rows = Math.ceil(quote.rows.length / columns);
    const width = Math.min(640, Math.floor(8000 / (rows * 1.4)));
    const height = Math.floor(width * 1.4);
    canvas.width = columns * width;
    canvas.height = rows * height;
    const ctx = canvas.getContext("2d");
    try {
      if (!ctx || width < 100) throw new Error();
      ctx.fillStyle = "#101513";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const [index, item] of quote.rows.entries()) {
        if (!open.isConnected) return;
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.src = item.product.image;
        let timeout;
        try {
          await Promise.race([
            image.decode(),
            new Promise((_, reject) => { timeout = setTimeout(reject, 5000); })
          ]);
        } finally {
          clearTimeout(timeout);
        }
        const x = index % columns * width;
        const y = Math.floor(index / columns) * height;
        const scale = Math.min(width * .96 / image.naturalWidth, height * .81 / image.naturalHeight);
        const w = image.naturalWidth * scale;
        const h = image.naturalHeight * scale;
        ctx.drawImage(image, x + (width - w) / 2, y + (height * .84 - h) / 2, w, h);
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${width * .045}px sans-serif`;
        ctx.fillText(`${index + 1}. ${item.product.name}`, x + width * .04, y + height * .89, width * .92);
        ctx.fillStyle = "#dbf64f";
        ctx.fillText(`Tam. ${item.size || "a confirmar"}  •  Qtd. ${item.quantity}`, x + width * .04, y + height * .96, width * .92);
      }
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error();
      if (!open.isConnected) return;
      open.addEventListener("click", async () => {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          if (open.isConnected) feedback("Foto copiada. Cole na conversa após enviar a mensagem.");
        } catch { /* A mensagem de texto continua disponível. */ }
      });
    } catch { /* Fotos externas podem não permitir a cópia. */ }
  }

  function renderPanel() {
    const titles = { search: "Buscar peças", categories: "Categorias", favorites: "Favoritos", bag: "Sua sacola", checkout: "Revisar pedido", thanks: "Seu pedido" };
    let body = "";
    let title = titles[displayedPanel];
    if (displayedPanel === "search") body = `<label for="search-input">Nome ou categoria</label><input id="search-input" type="search" placeholder="Ex.: polo ou camiseta preta"><p id="search-status" class="sr-only" role="status"></p><div class="product-grid" id="search-results"></div>`;
    if (displayedPanel === "categories") body = renderCategories();
    if (displayedPanel === "favorites") body = `<div class="product-grid">${cards(visible().filter(product => favorites.has(product.id)), "Toque no coração de uma peça para salvar aqui.")}</div>`;
    if (displayedPanel === "bag") body = renderBag();
    if (displayedPanel === "checkout") body = renderCheckout();
    const order = displayedPanel === "thanks" ? receipt : null;
    if (order) body = renderThanks(order);
    if (displayedPanel === "product") {
      const product = getProduct(activeProductId);
      title = product?.name || "Peça indisponível";
      body = product ? detail(product) : empty("Consulte o catálogo para ver as peças disponíveis.");
    }
    $("#dialog-title").textContent = title || "";
    content.innerHTML = `${body}<p data-feedback role="status" class="dialog-feedback"></p>`;
    if (order) preparePhoto(order);
    if (displayedPanel === "checkout" && restoredOrder) {
      const form = $("[data-order]",content);
      if (form) {
        form.elements.name.value = restoredOrder.customer;
        form.elements.phone.value = restoredOrder.phone;
        form.elements.coupon.value = restoredOrder.code;
        checkoutQuote(form);
      }
    }
    if (displayedPanel === "bag" && restoredOrder) feedback("Pedido já registrado. Alterações geram um novo pedido.");
    content.scrollTop = 0;
    if (displayedPanel === "search") renderSearch("");
  }

  function openPanel(name, opener) {
    if (!dialog.open) trigger = opener;
    $("#bag-toast").hidden = true;
    displayedPanel = name;
    $$(".bottom-nav button").forEach(button => {
      button.setAttribute("aria-expanded", String(button.dataset.panel === name));
      button.setAttribute("aria-controls", "dialog");
    });
    renderPanel();
    if (!dialog.open) dialog.showModal();
    ($("#search-input", content) || $("button", dialog)).focus();
  }

  function saveBag() {
    Z.writeLocal(Z.keys.bag, bag);
    bagCount();
  }

  function feedback(text) {
    $("[data-feedback]", content).textContent = text;
  }

  function setTheme(theme, persist = true) {
    theme = theme === "light" ? "light" : "dark";
    if (persist) document.documentElement.dataset.themeMotion = "on";
    document.documentElement.dataset.theme = theme;
    $("[data-theme-toggle]").setAttribute("aria-pressed", String(theme === "dark"));
    $('meta[name="theme-color"]').content = theme === "dark" ? "#0e1012" : "#eef0e8";
    if (persist) Z.writeLocal(Z.keys.theme, theme);
  }

  document.addEventListener("click", async event => {
    const action = event.target.closest("button, a");
    if (!action) return;
    const data = action.dataset;
    if(action.matches(".zoom"))action.classList.toggle("large");
    if(data.thumb) $(".dialog-photo",content).src=data.thumb;
    if (data.themeToggle !== undefined) setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    if (data.catalog !== undefined) switchCategory(data.catalog, false, true);
    if (data.filter !== undefined) switchCategory(data.filter);
    if (data.panel === "bag" && displayedPanel === "thanks" && receipt) {
      restoredOrder = receipt;
      bag = receipt.rows.map(({product, unit, combo, ...line}) => line);
      saveBag();
    }
    if (data.panel) openPanel(data.panel, action);
    if (data.closeOrder !== undefined) dialog.close();
    if (data.product) {
      activeProductId = data.product;
      openPanel("product", action);
    }
    if (data.category !== undefined) {
      pendingCategory = data.category;
      dialog.close();
    }
    if (data.favorite) {
      const id = data.favorite;
      if (favorites.has(id)) favorites.delete(id);
      else favorites.add(id);
      Z.writeLocal(Z.keys.favorites, [...favorites]);
      $$("[data-favorite]").filter(button => button.dataset.favorite === id)
        .forEach(button => button.setAttribute("aria-pressed", String(favorites.has(id))));
      if (displayedPanel === "favorites") {
        renderPanel();
        ($("[data-favorite]", content) || $("button", dialog)).focus();
      }
    }
    if (data.quantity) {
      const item = bag[Number(data.line)];
      if (!item) return;
      const delta = Number(data.quantity);
      const related = getProduct(item.id);
      if (delta > 0 && (!related || Z.stockRemaining(related, bag,item.size) <= 0 || item.quantity >= 99)) return;
      item.quantity += delta;
      bag = bag.filter(entry => entry.quantity > 0);
      saveBag();
      renderPanel();
      const replacement = $$("[data-quantity]", content).find(button =>
        button.dataset.line === data.line && button.dataset.quantity === data.quantity && !button.disabled);
      (replacement || $("[data-quantity]", content) || $("button", dialog)).focus();
    }
  });

  function checkoutQuote(form){
    const code=form.elements.coupon.value.trim().toUpperCase();
    const q=Z.quote(bag,catalog,code);
    const valid=!code || catalog.coupons?.some(c=>c.code===code);
    $("[data-total]",form).innerHTML=(!valid?"Cupom inválido":q.rebate?"Desconto de "+Z.value(q.rebate):"")+totals(q);
    return valid?q:null;
  }
  dialog.addEventListener("submit", async event => {
    if(event.target.matches("[data-order]")){
      event.preventDefault();
      if(sending)return;
      const form=event.target,q=checkoutQuote(form);
      if(!q || q.stockConflicts.length || !q.rows.length)return feedback("Confira a sacola e o cupom.");
      const name=form.elements.name.value.trim(),phone=form.elements.phone.value.replace(/\D/g,"").replace(/^55(?=\d{10,11}$)/,"");
      if(name.length<2 || !/^\d{10,11}$/.test(phone))return feedback("Informe nome e telefone com DDD.");
      const body=JSON.stringify({name,phone,items:q.rows.map(({product,unit,combo,...line})=>line),total:q.total,code:q.code});
      if(restoredOrder?.body===body){
        receipt=restoredOrder;restoredOrder=null;
        bag=[];saveBag();openPanel("thanks",trigger);return;
      }
      if(lastBody!==body){lastKey=crypto.randomUUID();lastBody=body}
      sending=true;
      const submit=$("button",form);
      submit.disabled=true;submit.textContent="Registrando…";
      try{
        const local=dataSource.snapshot().mode==="local";
        if(!local){
          const r=await fetch("api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...JSON.parse(body),id:lastKey})});
          if(!r.ok)throw Error((await r.json()).error);
        }
        restoredOrder=null;receipt={...q,body,phone,ref:local?"via WhatsApp":"#"+lastKey.slice(0,8),customer:name};
        lastBody=null;
        for(const line of q.rows){
          const e=bag.find(i=>i.id===line.id&&i.size===line.size&&i.color===line.color);
          if(e)e.quantity-=line.quantity;
        }
        bag=bag.filter(i=>i.quantity>0);saveBag();openPanel("thanks",trigger);
      }catch(e){feedback(e.message||"Falha ao registrar. Tente novamente.")}
      finally{sending=false;submit.disabled=false;submit.textContent="Finalizar compra"}
      return;
    }
    if (!event.target.matches("[data-add]")) return;
    event.preventDefault();
    const product = getProduct(activeProductId);
    if (!product) return;
    if (Z.stockRemaining(product, bag) <= 0) return feedback("A disponibilidade desta peça mudou.");
    const size = new FormData(event.target).get("size");
    if (!sizes.includes(size)) return feedback("Selecione o tamanho desejado.");
    const color=new FormData(event.target).get("color")||"";
    if(Z.stockRemaining(product,bag,size)<=0)return feedback("Tamanho esgotado.");
    const match = bag.find(item => (item.color||"")===color && item.id === activeProductId && Z.normalize(item.size) === Z.normalize(size));
    if (match?.quantity >= 99) return feedback("O limite é de 99 unidades para esta peça.");
    if (match) match.quantity++;
    else bag.push({ id: activeProductId, size, color, quantity: 1 });
    saveBag();
    const img=$(".dialog-photo",content),dest=$('.bottom-nav [data-panel="bag"]');
    if(img&&dest&&!reducedMotion.matches){
      const a=img.getBoundingClientRect(),b=dest.getBoundingClientRect(),fly=img.cloneNode();
      fly.className="";fly.style.cssText=`position:fixed;left:${a.left+a.width/2-32}px;top:${a.top+a.height/2-32}px;width:64px;height:64px;border-radius:16px;object-fit:cover;z-index:99999;pointer-events:none`;
      document.body.append(fly);
      fly.animate([{},{transform:`translate(${b.left+b.width/2-a.left-a.width/2}px,${b.top-a.top-a.height/2}px) scale(.18)`,opacity:.2}],{duration:560,easing:"ease-in"}).onfinish=()=>fly.remove();
    }
    dialog.close();
    showToast(product.name);
  });

  dialog.addEventListener("change",event=>{
    const i=event.target.dataset.fix;
    if(i===undefined || !sizes.includes(event.target.value))return;
    const item=bag[Number(i)];
    const other=bag.find(e=>e!==item && e.id===item.id && e.size===event.target.value && (e.color||"")===(item.color||""));
    if(other){
      if(other.quantity+item.quantity>99)return feedback("Reduza a quantidade.");
      other.quantity+=item.quantity;bag.splice(Number(i),1);
    }else item.size=event.target.value;
    saveBag();renderPanel();
  });
  dialog.addEventListener("input", event => {
    if(event.target.name==="coupon")checkoutQuote(event.target.form);
    if (event.target.id === "search-input") renderSearch(event.target.value);
  });

  dialog.addEventListener("close", () => {
    displayedPanel = "";
    $$(".bottom-nav button").forEach(button => button.setAttribute("aria-expanded", "false"));
    if (pendingCategory !== null) {
      switchCategory(pendingCategory, true, true);
      pendingCategory = null;
    } else if (trigger?.isConnected) {
      trigger.focus({ preventScroll: true });
    }
  });

  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });

  function updateHome() {
    if (scrollY < 100) $("[data-home]").setAttribute("aria-current", "location");
    else $("[data-home]").removeAttribute("aria-current");
  }

  if (!reducedMotion.matches && "IntersectionObserver" in window) {
    const watcher = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove("is-waiting");
        watcher.unobserve(entry.target);
      }
    }, { threshold: .06, rootMargin: "0px 0px 75px 0px" });
    $$(".reveal").forEach(section => {
      if (section.getBoundingClientRect().top > innerHeight) section.classList.add("is-waiting");
      watcher.observe(section);
    });
  }

  window.addEventListener("scroll", updateHome, { passive: true });
  window.addEventListener("storage", event => {
    if (event.key === Z.keys.catalog && (location.protocol === "file:" || new URLSearchParams(location.search).get("prever") === "1")) {
      applyCatalog(dataSource.snapshot().catalog);
    }
  });
  document.addEventListener("visibilitychange", async () => {
    if (!document.hidden && dataSource.snapshot().mode === "online") {
      const previous = dataSource.snapshot().revision;
      const current = await dataSource.refresh();
      if (current.revision !== previous) {
        applyCatalog(current.catalog);
        if (dialog.open && ["bag", "checkout", "thanks"].includes(displayedPanel)) renderPanel();
      }
    }
  });
  updateHome();
  applyCatalog(dataSource.snapshot().catalog);
  dataSource.ready.then(({ catalog: loaded }) => {
    applyCatalog(loaded);
    runIntro();
    if (dialog.open && ["bag", "checkout", "thanks"].includes(displayedPanel)) renderPanel();
  });
})();
