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
  const endpoint = new URL("api/catalog", location.href);
  let catalog = Z.seed;
  let revision = 0;
  let mode = location.protocol === "file:" ? "local" : "connecting";
  let adminAllowed = false;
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

  function card(product) {
    const id = Z.escape(product.id);
    const name = Z.escape(product.name);
    const combo = Z.inCombo(product, catalog);
    const label = product.sale !== null ? `-${Math.round(100 * (product.price - product.sale) / product.price)}%` : combo ? "Combo" : product.category;
    return `<article class="product-card glass">
      <button class="product-trigger" type="button" data-product="${id}" aria-label="Ver detalhes: ${name}">
        <span class="product-media">${photo(product)}<span class="product-tag ${product.sale !== null || combo ? "is-offer" : ""}">${Z.escape(label)}</span></span>
        <span class="product-info"><span><small>${Z.escape(product.category)}</small><strong>${name}</strong>${pricing(product)}</span><span class="product-plus">${icon("plus")}</span></span>
      </button>
      <button class="icon-button favorite-button" type="button" data-favorite="${id}" aria-label="Favoritar ${name}" aria-pressed="${favorites.has(product.id)}">${icon("heart")}</button>
    </article>`;
  }

  const empty = message => `<p class="empty-state">${message}</p>`;
  const cards = (list, fallback) => list.length ? list.map(card).join("") : empty(fallback);

  function renderHero() {
    const featured = Z.featuredProduct(catalog);
    if (!featured) {
      $("#hero-price").innerHTML = "";
      return;
    }
    $("#hero-photo").src = featured.image;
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
    if (!getFilters().some(([id]) => id === category)) category = "";
    renderHero();
    renderOffers();
    renderFilters();
    renderCatalog();
    bagCount();
  }

  function useLocal() {
    mode = "local";
    adminAllowed = true;
    try { applyCatalog(Z.validate(Z.readLocal(Z.keys.catalog, Z.seed))); }
    catch { applyCatalog(Z.seed); }
  }

  async function refresh() {
    if (location.protocol === "file:") {
      useLocal();
      return;
    }
    try {
      const response = await fetch(endpoint, { cache: "no-store", headers: { Accept: "application/json" } });
      const validJson = response.headers.get("content-type")?.includes("application/json");
      if ((response.ok && !validJson) || (response.status === 404 && !validJson)) {
        useLocal();
        return;
      }
      if (!response.ok || !validJson) throw new Error("Falha ao carregar o catálogo.");
      const data = await response.json();
      mode = "online";
      adminAllowed = data.canManage === true;
      if (revision !== data.revision || revision === 0) applyCatalog(Z.validate(data.catalog));
      revision = data.revision;
    } catch {
      mode = "unavailable";
      adminAllowed = false;
    }
  }

  async function publish(next, expectedRevision) {
    const valid = Z.validate(next);
    if (!adminAllowed) throw new Error("Seu acesso não permite salvar o catálogo.");
    if (mode === "local") {
      if (!Z.writeLocal(Z.keys.catalog, valid)) throw new Error("O navegador não conseguiu salvar. Libere espaço ou reduza as fotos.");
      applyCatalog(valid);
      return { catalog, revision, mode };
    }
    const response = await fetch(endpoint, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ catalog: valid, revision: expectedRevision })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Não foi possível salvar agora.");
    revision = result.revision;
    applyCatalog(Z.validate(result.catalog));
    return { catalog, revision, mode };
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
    return `${photo(product, 'class="dialog-photo"', false)}${pricing(product)}${promo}
      <p class="dialog-copy">${Z.escape(product.description)}</p>
      <form class="detail-form" data-add>
        <label for="size">Tamanho desejado (opcional)</label>
        <input name="size" id="size" maxlength="35" placeholder="Ex.: M ou GG">
        <button type="submit" class="button button-accent">${icon("bag")} Adicionar à sacola</button>
      </form>
      <button type="button" class="button button-outline" data-panel="bag">Ver sacola</button>`;
  }

  function consultation(quote) {
    const lines = quote.rows.map(row =>
      `• ${row.quantity} × ${row.product.name}${row.size ? ` (${row.size})` : ""}${row.unit === null ? " · valor a consultar" : ` · ${Z.value(row.unit)} por unidade`}`
    );
    if (quote.discount) lines.push(`Desconto do combo: ${Z.value(quote.discount)}`);
    if (quote.total) lines.push(`${quote.unpricedQuantity ? "Subtotal das peças com preço" : "Subtotal estimado"}: ${Z.value(quote.total)}`);
    return ["Olá, Zero71 Company! Gostaria de consultar estas peças:", ...lines, "Podem confirmar tamanhos, valores e disponibilidade?"].join("\n");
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
          <button class="icon-button" type="button" data-line="${line}" data-quantity="1" aria-label="Aumentar quantidade de ${label}" ${row.quantity >= 99 ? "disabled" : ""}>${icon("plus")}</button>
        </div>
      </div>`;
    });
    return `${rows.join("")}<div class="bag-summary">
      ${quote.discount ? `<p class="discount-line"><span>Desconto do combo</span><strong>− ${Z.value(quote.discount)}</strong></p>` : ""}
      ${quote.total ? `<p class="bag-total"><span>${quote.unpricedQuantity ? "Subtotal das peças com preço" : "Subtotal estimado"}</span><strong>${Z.value(quote.total)}</strong></p>` : ""}
      ${quote.unpricedQuantity ? '<p class="dialog-copy">Peças sob consulta ficam fora do subtotal.</p>' : ""}
      <p class="dialog-copy">Copie a seleção para perguntar à loja sobre o pedido.</p>
      <button class="button button-outline" type="button" data-copy>Copiar mensagem</button>
      <textarea id="order-message" aria-label="Mensagem de consulta" readonly rows="5" hidden>${Z.escape(consultation(quote))}</textarea>
      <a class="button button-accent" href="${Z.instagram}" target="_blank" rel="noopener">${icon("chat")} Abrir Instagram da loja</a>
    </div>`;
  }

  function renderPanel() {
    const titles = { search: "Buscar peças", categories: "Categorias", favorites: "Favoritos", bag: "Sua sacola" };
    let body = "";
    let title = titles[displayedPanel];
    if (displayedPanel === "search") body = `<label for="search-input">Nome ou categoria</label><input id="search-input" type="search" placeholder="Ex.: polo ou camiseta preta"><p id="search-status" class="sr-only" role="status"></p><div class="product-grid" id="search-results"></div>`;
    if (displayedPanel === "categories") body = renderCategories();
    if (displayedPanel === "favorites") body = `<div class="product-grid">${cards(visible().filter(product => favorites.has(product.id)), "Toque no coração de uma peça para salvar aqui.")}</div>`;
    if (displayedPanel === "bag") body = renderBag();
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

  function setTheme(theme) {
    document.documentElement.dataset.themeMotion = "on";
    document.documentElement.dataset.theme = theme;
    $("[data-theme-toggle]").setAttribute("aria-pressed", String(theme === "dark"));
    $('meta[name="theme-color"]').content = theme === "dark" ? "#0e1012" : "#eef0e8";
    Z.writeLocal(Z.keys.theme, theme);
  }

  document.addEventListener("click", async event => {
    const action = event.target.closest("button, a");
    if (!action) return;
    const data = action.dataset;
    if (data.themeToggle !== undefined) setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    if (data.catalog !== undefined) switchCategory(data.catalog, false, true);
    if (data.filter !== undefined) switchCategory(data.filter);
    if (data.panel) openPanel(data.panel, action);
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
      item.quantity += Number(data.quantity);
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
    if (!getProduct(activeProductId)) return;
    const size = String(new FormData(event.target).get("size") || "").trim().replace(/\s+/g, " ");
    const match = bag.find(item => item.id === activeProductId && Z.normalize(item.size) === Z.normalize(size));
    if (match?.quantity >= 99) return feedback("O limite é de 99 unidades para esta peça.");
    if (match) match.quantity++;
    else bag.push({ id: activeProductId, size, quantity: 1 });
    saveBag();
    feedback("Peça adicionada à sacola.");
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
    if (event.key === Z.keys.catalog && mode === "local") useLocal();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && mode === "online") refresh();
  });
  $("[data-theme-toggle]").setAttribute("aria-pressed", String(document.documentElement.dataset.theme === "dark"));
  updateHome();
  applyCatalog(catalog);
  const ready = refresh();
  window.ZeroShop = {
    ready, refresh, publish, icon,
    snapshot: () => ({ catalog, revision, mode, adminAllowed })
  };
})();
