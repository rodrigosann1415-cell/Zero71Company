"use strict";

(() => {
  const photo = n => `assets/zero71-${String(n).padStart(2, "0")}.webp`;
  const photos = [
    "Camiseta preta com estampa branca", "Polo degradê vermelha", "Kit branco com bermuda",
    "Camiseta branca com estampa em chamas", "Polo branca clássica", "Camiseta azul com estampa branca",
    "Camiseta preta com estampa colorida", "Camiseta preta com estampa azul", "Camiseta preta com lettering vermelho",
    "Polo preta com zíper", "Polo branca de botão", "Polo preta com etiqueta",
    "Camiseta azul-marinho estampada", "Detalhe da polo preta", "Camiseta branca com estampa preta",
    "Kit preto e vermelho", "Polo branca com pequeno bordado"
  ].map((name, index) => ({ name, path: photo(index + 1) }));

  const product = (id, index, category, price = null, sale = null, visible = true) => ({
    id, name: photos[index - 1].name, category, price, sale, visible,
    image: photo(index), description: "Consulte a loja sobre tamanhos e disponibilidade."
  });

  const seed = {
    products: [
      product("preta-branca", 1, "Camisetas", 12000, 8990),
      product("azul-branca", 6, "Camisetas", 12000, 8990),
      product("branca-preta", 15, "Camisetas", 12000, 8990),
      product("branca-chamas", 4, "Camisetas"),
      product("polo-ziper", 10, "Polos"),
      product("kit-franjas", 3, "Kits"),
      product("preta-colorida", 7, "Camisetas"),
      product("preta-azul", 8, "Camisetas"),
      product("preta-vermelha", 9, "Camisetas"),
      product("azul-estampada", 13, "Camisetas"),
      product("polo-branca", 11, "Polos"),
      product("polo-preta", 12, "Polos"),
      product("polo-degrade", 2, "Polos", null, null, false),
      product("polo-classica", 5, "Polos", null, null, false),
      product("kit-vermelho", 16, "Kits", null, null, false),
      product("polo-bordado", 17, "Polos", null, null, false)
    ],
    combo: { enabled: true, unit: 6900, pair: 12000, products: ["branca-chamas"] }
  };

  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const keys = { catalog: "zero71-catalog-v2", favorites: "zero71-favorites-v1", bag: "zero71-bag-v1", theme: "zero71-theme-v2" };
  const instagram = "https://www.instagram.com/zero71companyy_/";
  const featuredProduct = catalog => catalog.products.find(item => item.visible && item.sale !== null)
    || catalog.products.find(item => item.visible);

  function readLocal(key, fallback = null) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }

  function writeLocal(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }

  const value = cents => money.format(cents / 100).replace(/\u00a0/g, " ");
  const normalize = text => String(text).toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const escape = text => String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function number(cents, nullable = false) {
    if (cents === null && nullable) return null;
    if (!Number.isSafeInteger(cents) || cents < 1 || cents > 99999999) throw new Error("Informe um valor válido, maior que zero.");
    return cents;
  }

  function parseMoney(input) {
    const text = input.trim().replace(/^R\$\s*/, "");
    if (!text) return null;
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text) && !/^\d+\.\d{1,2}$/.test(text)) {
      throw new Error("Use valores como 89,90 ou 120.");
    }
    const decimal = text.includes(",") ? text.replaceAll(".", "").replace(",", ".")
      : /^\d{1,3}(?:\.\d{3})+$/.test(text) ? text.replaceAll(".", "") : text;
    return number(Math.round(Number(decimal) * 100));
  }

  function textField(input, limit, required = true) {
    if (typeof input !== "string") throw new Error("Preencha os campos do catálogo.");
    const text = input.trim();
    if ((required && !text) || text.length > limit) throw new Error(`Use até ${limit} caracteres no campo.`);
    return text;
  }

  function validateImage(input) {
    if (typeof input !== "string" || input.length > 210000) throw new Error("A imagem é grande demais. Escolha uma foto menor.");
    const text = input.trim();
    if (photos.some(photo => photo.path === text)) return text;
    if (/^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(text)) return text;
    try {
      const url = new URL(text);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch { /* A mensagem abaixo explica os formatos aceitos. */ }
    throw new Error("Escolha uma foto do acervo, envie um arquivo ou informe uma URL HTTPS.");
  }

  function validate(catalog) {
    if (!catalog || !Array.isArray(catalog.products) || catalog.products.length > 120 || !catalog.combo) {
      throw new Error("Catálogo inválido. O limite é de 120 peças.");
    }
    const ids = new Set();
    const products = catalog.products.map(item => {
      if (!item || !/^[a-z0-9-]{1,60}$/.test(item.id) || ids.has(item.id)) throw new Error("Uma peça tem identificação inválida.");
      ids.add(item.id);
      const price = number(item.price, true);
      const sale = number(item.sale, true);
      if (sale !== null && (price === null || sale >= price)) throw new Error("O preço promocional deve ser menor que o preço normal.");
      return {
        id: item.id, name: textField(item.name, 75), category: textField(item.category, 32),
        description: textField(item.description, 450, false), image: validateImage(item.image),
        visible: item.visible === true, price, sale
      };
    });
    const source = catalog.combo;
    const included = Array.isArray(source.products) ? [...new Set(source.products)].filter(id => ids.has(id)) : [];
    const combo = { enabled: source.enabled === true, unit: number(source.unit, true), pair: number(source.pair, true), products: included };
    if (combo.enabled) {
      if (!combo.unit || !combo.pair || combo.pair >= 2 * combo.unit) throw new Error("O combo de 2 precisa custar menos que duas unidades.");
      if (!combo.products.some(id => products.find(item => item.id === id && item.visible))) throw new Error("Selecione ao menos uma peça visível para o combo.");
      if (products.some(item => included.includes(item.id) && item.sale !== null)) throw new Error("Use a oferta individual ou o combo em cada peça.");
    }
    const result = { products, combo };
    if (JSON.stringify(result).length > 740000) throw new Error("O catálogo ultrapassou o limite de imagens enviadas. Use fotos menores ou links HTTPS.");
    return result;
  }

  function inCombo(product, catalog) {
    return catalog.combo.enabled && catalog.combo.products.includes(product.id);
  }

  function itemPrice(product, catalog) {
    if (inCombo(product, catalog)) return catalog.combo.unit;
    return product.sale ?? product.price;
  }

  function quote(entries, catalog) {
    let knownSubtotal = 0;
    let comboQuantity = 0;
    let unpricedQuantity = 0;
    const rows = [];
    for (const entry of entries) {
      const product = catalog.products.find(item => item.visible && item.id === entry.id);
      if (!product) continue;
      const unit = itemPrice(product, catalog);
      const combo = inCombo(product, catalog);
      if (combo) comboQuantity += entry.quantity;
      if (unit === null) unpricedQuantity += entry.quantity;
      else knownSubtotal += unit * entry.quantity;
      rows.push({ ...entry, product, unit, combo });
    }
    const pairs = Math.floor(comboQuantity / 2);
    const discount = pairs ? pairs * (2 * catalog.combo.unit - catalog.combo.pair) : 0;
    return { rows, pairs, discount, total: knownSubtotal - discount, unpricedQuantity };
  }

  const assetAttributes = 'width="690" height="1000" decoding="async"';
  const theme = readLocal(keys.theme, "dark") === "light" ? "light" : "dark";
  if (typeof document !== "undefined") document.documentElement.dataset.theme = theme;
  globalThis.Zero71 = {
    seed, photos, keys, instagram, featuredProduct, assetAttributes, readLocal, writeLocal,
    value, normalize, escape, parseMoney, validate, inCombo, itemPrice, quote
  };
})();
