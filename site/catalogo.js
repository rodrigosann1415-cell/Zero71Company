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
    image: photo(index), video: "", stock: null, showStock: false, description: "Consulte a loja sobre tamanhos e disponibilidade."
  });

  const defaults = {
    name: "Zero71 Company",
    instagram: "https://www.instagram.com/zero71companyy_/",
    whatsapp: "",
    logo: "assets/logo-zero71-hd.webp",
    intro: true,
    theme: "dark",
    accent: "#daf64c",
    kicker: "Camisetas, polos e kits",
    heroTop: "A RUA",
    heroBottom: "É NOSSA.",
    heroPhoto: "",
    heroBack: photo(13),
    offersTitle: "Ofertas da vitrine",
    catalogTitle: "Escolha suas peças",
    editorialTop: "Mais peças",
    editorialBottom: "no Instagram.",
    editorialText: "Fale com a Zero71 para confirmar tamanhos, disponibilidade e condições das ofertas.",
    editorialPhoto: photo(12),
    editorialDetail: photo(14),
    footer: "Confirme tamanhos e condições com a loja.",
    thanksTitle: "Obrigado por escolher a Zero71!",
    thanksText: "Seu pedido está pronto. Toque em Enviar na conversa para encaminhá-lo à loja."
  };
  const seed = {
    store: defaults,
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
  const featuredProduct = catalog => catalog.products.find(item => item.visible && item.stock !== 0 && item.sale !== null)
    || catalog.products.find(item => item.visible && item.stock !== 0);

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
    if (text === "assets/logo-zero71.webp") return defaults.logo;
    if (text === defaults.logo || photos.some(photo => photo.path === text)) return text;
    if (/^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(text)) return text;
    try {
      const url = new URL(text);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch { /* A mensagem abaixo explica os formatos aceitos. */ }
    throw new Error("Escolha uma foto do acervo, envie um arquivo ou informe uma URL HTTPS.");
  }

  function validateVideo(input) {
    const text = textField(input ?? "", 700, false);
    if (!text) return "";
    if (/^(?:assets\/videos\/|api\/videos\/)[a-zA-Z0-9-][a-zA-Z0-9_-]{0,90}\.(?:mp4|webm)$/i.test(text)) return text;
    try {
      const url = new URL(text);
      if (url.protocol === "https:" && !url.username && !url.password && /\.(?:mp4|webm)$/i.test(url.pathname)) return url.href;
    } catch { /* A mensagem abaixo explica os formatos. */ }
    throw new Error("Use um link direto HTTPS para um vídeo MP4 ou WebM, ou envie um arquivo.");
  }

  function stockValue(input) {
    if (input === "" || input == null) return null;
    if (typeof input === "string" && !/^\d+$/.test(input.trim())) throw new Error("Informe uma quantidade inteira de 0 a 99.999.");
    const result = Number(input);
    if (!Number.isSafeInteger(result) || result < 0 || result > 99999) throw new Error("Informe uma quantidade inteira de 0 a 99.999.");
    return result;
  }

  function contactUrl(input) {
    if (!input.trim()) return "";
    try {
      const url = new URL(input.trim());
      if (url.protocol === "https:" && !url.username && !url.password && /^(?:www\.)?instagram\.com$/i.test(url.hostname)) {
        return url.href;
      }
    } catch { /* O formato é tratado abaixo. */ }
    throw new Error("Informe um endereço completo do Instagram, começando com https://.");
  }

  function whatsappNumber(input) {
    const text = String(input ?? "").trim();
    if (!text) return "";
    if (!/^\+?[0-9\s().-]+$/.test(text)) throw new Error("Informe o WhatsApp com DDI, DDD e número.");
    let digits = text.replace(/\D/g, "");
    if (!text.startsWith("+") && /^\d{10,11}$/.test(digits)) digits = `55${digits}`;
    if (!/^[1-9]\d{7,14}$/.test(digits) || (digits.startsWith("55") && !/^55[1-9]\d{9,10}$/.test(digits))) {
      throw new Error("Informe o WhatsApp com DDI, DDD e número. Exemplo de formato: +55 (71) 9XXXX-XXXX.");
    }
    return digits;
  }

  function validateStore(input) {
    const store = { ...defaults, ...input };
    if (!/^#[0-9a-f]{6}$/i.test(store.accent)) throw new Error("Escolha uma cor de destaque válida.");
    if (!["dark", "light"].includes(store.theme)) throw new Error("Escolha o tema inicial.");
    return {
      name: textField(store.name, 55),
      instagram: contactUrl(textField(store.instagram, 220, false)),
      whatsapp: whatsappNumber(store.whatsapp),
      logo: validateImage(store.logo),
      intro: store.intro !== false,
      theme: store.theme,
      accent: store.accent.toLowerCase(),
      kicker: textField(store.kicker, 60, false),
      heroTop: textField(store.heroTop, 32),
      heroBottom: textField(store.heroBottom, 32, false),
      heroPhoto: store.heroPhoto ? validateImage(store.heroPhoto) : "",
      heroBack: validateImage(store.heroBack),
      offersTitle: textField(store.offersTitle, 64),
      catalogTitle: textField(store.catalogTitle, 64),
      editorialTop: textField(store.editorialTop, 72),
      editorialBottom: textField(store.editorialBottom, 72, false),
      editorialText: textField(store.editorialText, 320, false),
      editorialPhoto: validateImage(store.editorialPhoto),
      editorialDetail: validateImage(store.editorialDetail),
      footer: textField(store.footer, 180, false),
      thanksTitle: textField(store.thanksTitle, 72),
      thanksText: textField(store.thanksText, 300)
    };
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
      const counts = ["P","M","G","GG"].map(k=>stockValue(item.grade?.[k]));
      const grade = counts.some(x=>x!==null) ? Object.fromEntries(["P","M","G","GG"].map((k,i)=>[k,counts[i]??0])) : null;
      const colors = [...new Set((item.colors||[]).map(c=>textField(c,32)))];
      const gallery = (item.gallery||[]).map(url=>validateImage(url));
      if(colors.length>20 || gallery.length>6) throw Error("Use até 20 cores e 6 fotos extras.");
      return {
        grade, colors, gallery,
        id: item.id, name: textField(item.name, 75), category: textField(item.category, 32),
        description: textField(item.description, 450, false), image: validateImage(item.image), video: validateVideo(item.video),
        visible: item.visible === true, price, sale, stock: grade ? counts.reduce((a,b)=>a+b,0) : stockValue(item.stock), showStock: item.showStock === true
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
    const coupons = (catalog.coupons||[]).map(({code,percent})=>{
      if(!/^[A-Z0-9_-]{2,24}$/.test(code)||!Number.isInteger(percent)||percent<1||percent>99) throw Error("Cupom inválido. Use NOME 10 para 10%.");
      return {code,percent};
    });
    if(new Set(coupons.map(c=>c.code)).size!==coupons.length) throw Error("Cupom repetido.");
    const result = { coupons, store: validateStore(catalog.store), products, combo };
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

  function stockRemaining(product, entries, size) {
    if(product.grade && size) return (product.grade[size]??0)-entries.reduce((a,e)=>a+(e.id===product.id && e.size===size?e.quantity:0),0);
    if (product.stock == null) return Infinity;
    return product.stock - entries.reduce((sum, entry) => sum + (entry.id === product.id ? entry.quantity : 0), 0);
  }

  function quote(entries, catalog, code="") {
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
    const stockConflicts = rows.filter(row => stockRemaining(row.product, rows,row.size) < 0 || (row.product.colors?.length ? !row.product.colors.includes(row.color) : !!row.color));
    const coupon = code && catalog.coupons?.find(c=>c.code===code);
    const rebate = Math.round((knownSubtotal-discount)*(coupon?.percent||0)/100);
    return { code, rebate, rows, pairs, discount, total: knownSubtotal - discount - rebate, unpricedQuantity, stockConflicts };
  }

  function orderMessage(summary, store) {
    const items = summary.rows.map((row, index) => {
      const price = row.unit === null ? "Valor sob consulta"
        : row.quantity === 1 ? value(row.unit)
        : `${row.quantity} × ${value(row.unit)} = ${value(row.quantity * row.unit)}`;
      return [
        `*${index + 1}. ${row.product.name}*`,
        `Tamanho: ${row.size || "A confirmar"}${row.color?" • Cor: "+row.color:""} • Quantidade: ${row.quantity}`,
        price
      ].join("\n");
    });
    const totals = [];
    if (summary.discount) totals.push(`Desconto do combo: − ${value(summary.discount)}`);
    if(summary.rebate) totals.push("Cupom "+summary.code+": − "+value(summary.rebate));
    if (summary.total) totals.push(`*${summary.unpricedQuantity ? "Subtotal" : "Total"}: ${value(summary.total)}*`);
    if (summary.unpricedQuantity) totals.push("Valor das peças sob consulta a confirmar.");
    return [
      `Olá, ${store.name}! Gostaria de fazer este pedido:`,
      ...items,
      totals.join("\n"),
      "Podem confirmar a disponibilidade e as opções de pagamento e entrega?"
    ].filter(Boolean).join("\n\n");
  }

  const assetAttributes = 'width="690" height="1000" decoding="async"';
  const theme = readLocal(keys.theme, "dark") === "light" ? "light" : "dark";
  if (typeof document !== "undefined") document.documentElement.dataset.theme = theme;
  globalThis.Zero71 = {
    seed, defaults, photos, keys, featuredProduct, assetAttributes, readLocal, writeLocal,
    value, normalize, escape, parseMoney, validate, validateImage, validateVideo, stockValue, stockRemaining, whatsappNumber, inCombo, itemPrice, quote, orderMessage
  };
})();
