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
  const startedAt = performance.now();
  let catalog = Z.seed;
  let toastTimer;
  let checkoutLink = "";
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

  function runIntro() {
    if (!catalog.store.intro || reducedMotion.matches || performance.now() - startedAt > 1700) return;
    try { if (sessionStorage.getItem("zero71-intro-seen")) return; }
    catch { /* A animação também funciona sem armazenamento. */ }
    const intro = $("#brand-intro");
    const image = $("img", intro);
    const start = () => {
      if (!image.naturalWidth || performance.now() - startedAt > 1700) return;
      try { sessionStorage.setItem("zero71-intro-seen", "1"); } catch { /* Sessão sem armazenamento. */ }
      intro.hidden = false;
      setTimeout(() => { intro.hidden = true; }, 1520);
    };
    if (image.complete) start();
    else image.addEventListener("load", start, { once: true });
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
    return `${photo(product, 'class="dialog-photo"', false)}${video}${pricing(product)}${promo}${stockLabel(product)}
      <p class="dialog-copy">${Z.escape(product.description)}</p>
      ${atLimit ? '<p class="dialog-copy">Esta peça está indisponível para adicionar à sacola.</p>' : `
      <form class="detail-form" data-add>
        <label for="size">Tamanho desejado</label>
        <input name="size" id="size" maxlength="35" required placeholder="Ex.: M, 42 ou Único">
        <button type="submit" class="button button-accent">${icon("bag")} Adicionar à sacola</button>
      </form>`}
      <button type="button" class="button button-outline" data-panel="bag">Ver sacola</button>`;
  }

  function productPhotoLink(product) {
    if (product.image.startsWith("https://")) return product.image;
    if (location.protocol !== "https:") return "";
    if (!product.image.startsWith("data:")) return new URL(product.image, location.href).href;
    const url = new URL("foto.html", location.href);
    url.searchParams.set("item", product.id);
    return url.href;
  }

  function totals(quote) {
    return `${quote.discount ? `<p class="discount-line"><span>Desconto do combo</span><strong>− ${Z.value(quote.discount)}</strong></p>` : ""}
      ${quote.total ? `<p class="bag-total"><span>${quote.unpricedQuantity ? "Subtotal dos itens com preço" : "Total dos produtos"}</span><strong>${Z.value(quote.total)}</strong></p>` : ""}
      ${quote.unpricedQuantity ? '<p class="dialog-copy">Itens sob consulta ficam fora do subtotal.</p>' : ""}`;
  }

  function orderDestination(quote) {
    const phone = catalog.store.whatsapp;
    const encoded = encodeURIComponent(Z.orderMessage(quote, catalog.store, productPhotoLink));
    const long = encoded.length > 6200;
    return { url: phone ? `https://wa.me/${phone}${long ? "" : `?text=${encoded}`}` : "", long };
  }

  function renderBag() {
    const quote = Z.quote(bag, catalog);
    if (!quote.rows.length) return empty("Sua sacola está vazia. Adicione as peças que você quer consultar.");
    const rows = quote.rows.map(row => {
      const line = bag.findIndex(item => item.id === row.id && item.size === row.size);
      const label = Z.escape(row.product.name);
      return `<div class="bag-row">
        ${photo(row.product)}
        <div><strong>${label}</strong><small>${Z.escape(row.size || "Tamanho a confirmar")}</small><small>${row.unit === null ? "Sob consulta" : `${Z.value(row.unit)} por unidade`}</small></div>
        <div class="quantity">
          <button class="icon-button" type="button" data-line="${line}" data-quantity="-1" aria-label="Diminuir quantidade de ${label}">${icon("minus")}</button><strong>${row.quantity}</strong>
          <button class="icon-button" type="button" data-line="${line}" data-quantity="1" aria-label="Aumentar quantidade de ${label}" ${row.quantity >= 99 || Z.stockRemaining(row.product, bag) <= 0 ? "disabled" : ""}>${icon("plus")}</button>
        </div>
      </div>`;
    });
    const canCheckout = !quote.stockConflicts.length;
    const destination = canCheckout ? orderDestination(quote) : { url: "" };
    const canSend = destination.url && !destination.long;
    const action = canSend
      ? `<a class="button button-accent checkout-primary" href="${Z.escape(destination.url)}" target="_blank" rel="noopener noreferrer" data-whatsapp-order>${icon("whatsapp")} Finalizar no WhatsApp</a>`
      : `<button class="button button-accent" type="button" data-panel="checkout" ${canCheckout ? "" : "disabled"}>${icon("whatsapp")} Finalizar pedido</button>`;
    return `${rows.join("")}<div class="bag-summary">
      ${totals(quote)}
      ${!canCheckout ? '<p class="checkout-alert">A disponibilidade mudou. Ajuste os itens indicados antes de prosseguir.</p>' : ""}
      ${quote.stockConflicts.length ? `<p class="dialog-copy">${Z.escape([...new Set(quote.stockConflicts.map(row => row.product.name))].join(", "))}</p>` : ""}
      ${action}
      ${canSend ? '<button class="button button-outline" type="button" data-panel="checkout">Revisar pedido</button>' : ""}
    </div>`;
  }

  function renderCheckout() {
    const quote = Z.quote(bag, catalog);
    const store = catalog.store;
    if (!quote.rows.length || quote.stockConflicts.length) return empty("Revise os itens da sacola antes de prosseguir.");
    const message = Z.orderMessage(quote, store, productPhotoLink);
    const { url: whatsapp, long } = orderDestination(quote);
    const button = whatsapp
      ? `<a class="button button-accent checkout-primary" href="${Z.escape(whatsapp)}" target="_blank" rel="noopener noreferrer" ${long ? "" : "data-whatsapp-order"}>${icon("whatsapp")} Abrir pedido no WhatsApp</a>`
      : (store.instagram ? `<a class="button button-accent" href="${Z.escape(store.instagram)}" target="_blank" rel="noopener">${icon("instagram")} Consultar pelo Instagram</a>` : "");
    const operation = !whatsapp ? "WhatsApp indisponível no momento. Você pode copiar a lista de peças."
      : long ? "O pedido ficou longo. Copie a mensagem e cole na conversa do WhatsApp."
        : "Seu pedido será aberto no WhatsApp da loja para você revisar e enviar.";
    const summary = quote.rows.map(row => `<li>${photo(row.product, "", false)}
      <div><strong>${Z.escape(row.product.name)}</strong><small>${row.quantity} × ${Z.escape(row.size || "Tamanho a confirmar")}</small></div>
      <b>${row.unit === null ? "Sob consulta" : Z.value(row.unit * row.quantity)}</b></li>`).join("");
    return `<ul class="checkout-list">${summary}</ul><div class="bag-summary checkout-summary">
       ${totals(quote)}<p class="dialog-copy">${operation}</p>
       ${button}
       <button class="button button-outline" type="button" data-copy>Copiar pedido</button>
       <textarea id="order-message" aria-label="Pedido" readonly rows="7" hidden>${Z.escape(message)}</textarea>
       <button class="button button-outline" type="button" data-panel="bag">Voltar à sacola</button>
    </div>`;
  }

  function renderThanks() {
    const store = catalog.store;
    return `<div class="thanks-mark"><img src="${Z.escape(store.logo)}" alt="Logo de ${Z.escape(store.name)}" width="150" height="150" ${store.logo === Z.defaults.logo ? "data-default-logo" : ""}></div>
      <div class="thanks-copy"><h3>${Z.escape(store.thanksTitle)}</h3><p class="dialog-copy">${Z.escape(store.thanksText)}</p></div>
      <div class="thanks-actions">
        ${checkoutLink ? `<a class="button button-accent checkout-primary" href="${Z.escape(checkoutLink)}" target="_blank" rel="noopener noreferrer">${icon("whatsapp")} Voltar ao WhatsApp</a>` : ""}
        <button class="button button-outline" type="button" data-close-order>Continuar comprando</button>
      </div>`;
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
    if (displayedPanel === "thanks") body = renderThanks();
    if (displayedPanel === "product") {
      const product = getProduct(activeProductId);
      title = product?.name || "Peça indisponível";
      body = product ? detail(product) : empty("Consulte o catálogo para ver as peças disponíveis.");
    }
    $("#dialog-title").textContent = title || "";
    content.innerHTML = `${body}<p data-feedback role="status" class="dialog-feedback"></p>`;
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
    if (data.themeToggle !== undefined) setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    if (data.catalog !== undefined) switchCategory(data.catalog, false, true);
    if (data.filter !== undefined) switchCategory(data.filter);
    if (data.panel) openPanel(data.panel, action);
    if (data.closeOrder !== undefined) dialog.close();
    if (data.whatsappOrder !== undefined) {
      if (Z.quote(bag, catalog).stockConflicts.length) {
        event.preventDefault();
        openPanel("bag", action);
        return;
      }
      checkoutLink = action.href;
      setTimeout(() => { if (dialog.open && ["bag", "checkout"].includes(displayedPanel)) openPanel("thanks", action); }, 0);
    }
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
      if (delta > 0 && (!related || Z.stockRemaining(related, bag) <= 0 || item.quantity >= 99)) return;
      item.quantity += delta;
      bag = bag.filter(entry => entry.quantity > 0);
      saveBag();
      renderPanel();
      const replacement = $$("[data-quantity]", content).find(button =>
        button.dataset.line === data.line && button.dataset.quantity === data.quantity && !button.disabled);
      (replacement || $("[data-quantity]", content) || $("button", dialog)).focus();
    }
    if (data.copy !== undefined) {
      const box = $("#order-message", content);
      try {
        await navigator.clipboard.writeText(box.value);
        if (box.isConnected) feedback("Mensagem copiada.");
      } catch {
        if (!box.isConnected) return;
        box.hidden = false;
        box.focus();
        box.select();
        feedback("Selecione e copie o texto da mensagem.");
      }
    }
  });

  dialog.addEventListener("submit", event => {
    if (!event.target.matches("[data-add]")) return;
    event.preventDefault();
    const product = getProduct(activeProductId);
    if (!product) return;
    if (Z.stockRemaining(product, bag) <= 0) return feedback("A disponibilidade desta peça mudou.");
    const size = String(new FormData(event.target).get("size") || "").trim().replace(/\s+/g, " ");
    if (!size) return feedback("Informe o tamanho desejado.");
    const match = bag.find(item => item.id === activeProductId && Z.normalize(item.size) === Z.normalize(size));
    if (match?.quantity >= 99) return feedback("O limite é de 99 unidades para esta peça.");
    if (match) match.quantity++;
    else bag.push({ id: activeProductId, size, quantity: 1 });
    saveBag();
    dialog.close();
    showToast(product.name);
  });

  dialog.addEventListener("input", event => {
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
        if (dialog.open && ["bag", "checkout"].includes(displayedPanel)) renderPanel();
      }
    }
  });
  updateHome();
  applyCatalog(dataSource.snapshot().catalog);
  dataSource.ready.then(({ catalog: loaded }) => {
    applyCatalog(loaded);
    runIntro();
    if (dialog.open && ["bag", "checkout"].includes(displayedPanel)) renderPanel();
  });
})();
