// Zero71 Company • Google Sheets. Cole este arquivo inteiro em Código.gs.
// Execute configurar uma vez na planilha privada e guarde as chaves nas Propriedades do script.
function configurar() {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  const props=PropertiesService.getScriptProperties();
  if(props.getProperty("Z71_DB") && props.getProperty("Z71_DB")!==ss.getId())throw Error("Projeto já vinculado a outra planilha.");
  const orders=ss.getSheetByName("Pedidos")||ss.insertSheet("Pedidos");
  if(!orders.getLastRow())orders.appendRow(["Pedido","Criado em","Cliente","WhatsApp","Peças","Cupom","Desconto (R$)","Total (R$)","Situação","Pagamento","Confirmado em","Versão"]);
  if(orders.getRange(1,1).getValue()!=="Pedido" || (orders.getLastColumn()>12 && orders.getRange(1,13).getValue()!=="Registro Zero71"))throw Error("Confira o cabeçalho da aba Pedidos.");
  orders.getRange(1,13,1,2).setValues([["Registro Zero71","Sequência"]]);
  orders.setFrozenRows(1);
  orders.getRange(1,1,1,14).setBackground("#192f28").setFontColor("#daf64c").setFontWeight("bold");
  orders.hideColumns(13,2);
  const cat=ss.getSheetByName("Catalogo71")||ss.insertSheet("Catalogo71");
  if(!cat.getLastRow())saveCatalog_(cat,1,Zero71.validate(Zero71.seed));
  if(cat.getRange(1,1).getValue()!=="Zero71")throw Error("Confira a aba Catalogo71.");
  props.setProperty("Z71_DB",ss.getId());
  for(const key of ["CHAVE_ADMIN","CHAVE_VENDAS"])if(!props.getProperty(key))props.setProperty(key,Utilities.getUuid()+Utilities.getUuid());
  SpreadsheetApp.flush();
  ss.toast("Abra as propriedades do script para consultar as chaves.","Zero71");
}
function saveCatalog_(sheet,revision,catalog){
  const data=Utilities.base64Encode(JSON.stringify(catalog),Utilities.Charset.UTF_8);
  const parts=data.match(/.{1,40000}/g);
  const width=Math.max(sheet.getLastColumn(),3+parts.length);
  if(sheet.getMaxColumns()<width)sheet.insertColumnsAfter(sheet.getMaxColumns(),width-sheet.getMaxColumns());
  const row=["Zero71",revision,parts.length,...parts];
  while(row.length<width)row.push("");
  sheet.getRange(1,1,1,width).setValues([row]);
}
function check_(condition,message){
  if(!condition){const err=new Error(message);err.safe=true;throw err;}
}
function doGet(){return result_({service:"Zero71",ready:!!PropertiesService.getScriptProperties().getProperty("Z71_DB")});}
function result_(data){return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);}
function doPost(e){
  const lock=LockService.getScriptLock();
  try{
    check_(e.postData.contents.length<17000000,"Envio muito grande.");
    const b=JSON.parse(e.postData.contents);
    check_(b.action==="manual"||e.postData.contents.length<950000,"Envio muito grande.");
    const props=PropertiesService.getScriptProperties();
    const admin=!!b.key && b.key===props.getProperty("CHAVE_ADMIN");
    const seller=admin || (!!b.key && b.key===props.getProperty("CHAVE_VENDAS"));
    if(["admin","save"].includes(b.action))check_(admin,"Chave administrativa inválida.");
    else if(!["catalog","create"].includes(b.action))check_(seller,"Chave de vendas inválida.");
    check_(lock.tryLock(15000),"Loja ocupada. Tente de novo.");
    const ss=SpreadsheetApp.openById(props.getProperty("Z71_DB"));
    return result_(process71_(ss,b));
  }catch(err){return result_({error:err.safe?err.message:"Confira a configuração da loja e os dados enviados."});}
  finally{if(lock.hasLock()){try{SpreadsheetApp.flush();}finally{lock.releaseLock();}}}
}
function process71_(ss,b){
  const sh=ss.getSheetByName("Pedidos"),cs=ss.getSheetByName("Catalogo71");
  const state=cs.getRange(1,1,1,cs.getLastColumn()).getValues()[0];
  const catalog=JSON.parse(Utilities.newBlob(Utilities.base64Decode(state.slice(3,3+state[2]).join(""))).getDataAsString("UTF-8"));
  let revision=Number(state[1]);
  const records=sh.getLastRow()>1?sh.getRange(2,13,sh.getLastRow()-1,2).getValues():[];
  const orders=records.map(([raw])=>raw?JSON.parse(raw):null);
  // Cada confirmação grava em uma única linha a venda e seu movimento de estoque.
  // O próximo salvamento do catálogo incorpora somente os movimentos já contabilizados.
  const base=revision;
  records.forEach(([,seq],index)=>{
    if(Number(seq)>base){
      const o=orders[index];
      check_(o && o.paid,"Registro de estoque inconsistente.");
      debit_(catalog,o);
      revision=Math.max(revision,Number(seq));
    }
  });
  if(b.action==="catalog"){
    catalog.products=catalog.products.filter(p=>p.visible);
    catalog.combo.products=catalog.combo.products.filter(id=>catalog.products.some(p=>p.id===id));
    if(!catalog.combo.products.length)catalog.combo.enabled=false;
    return {catalog,revision};
  }
  if(b.action==="admin")return {catalog,revision};
  if(b.action==="save"){
    check_(b.revision===revision,"Estoque ou catálogo alterado. Recarregue o painel.");
    const next=Zero71.validate(b.catalog);
    check_(!orders.some(o=>o&&!o.paid&&o.items.some(i=>!next.products.some(p=>p.id===i.id))),"Há pedidos pendentes. Oculte a peça em vez de excluir.");
    saveCatalog_(cs,revision+1,next);
    return {catalog:next,revision:revision+1};
  }
  if(b.action==="list")return {orders:orders.filter(Boolean).reverse()};
  check_(typeof b.id==="string" && /^[a-f0-9-]{36}$/.test(b.id),"Pedido inválido.");
  const pos=orders.findIndex(o=>o&&o.id===b.id);
  if(b.action==="photo"){
    const order=orders[pos];
    check_(order&&order.photo,"Pedido sem anexo.");
    const ref=photoRange71_(ss,b.id,order.photo.parts);
    return {image:ref.getValues().map(r=>r[1].slice(1)).join("")};
  }
  if(b.action==="create"||b.action==="manual"){
    check_(typeof b.name==="string" && b.name.trim().length>=2 && b.name.length<=80 && typeof b.phone==="string" && /^\d{10,11}$/.test(b.phone),"Confira nome e telefone com DDD.");
    check_(Array.isArray(b.items)&&b.items.length>0&&b.items.length<=100,"Confira os produtos.");
    const items=b.items.map(({id,size,color="",quantity})=>({id,size,color,quantity}));
    check_(items.every(i=>typeof i.id==="string"&&typeof i.color==="string"&&["P","M","G","GG"].includes(i.size)&&Number.isInteger(i.quantity)&&i.quantity>=1&&i.quantity<=99),"Confira tamanhos e quantidades.");
    check_(typeof b.code==="string"&&(!b.code||catalog.coupons.some(c=>c.code===b.code)),"Cupom inválido.");
    const q=Zero71.quote(items,catalog,b.code);
    check_(q.rows.length===items.length&&!q.stockConflicts.length&&q.total===b.total,"Preço ou estoque alterado. Atualize a vitrine.");
    const o={id:b.id,created:Date.now(),name:b.name.trim(),phone:b.phone,items:q.rows.map(({product,combo,...i})=>({...i,name:product.name})),code:b.code,total:q.total,discount:q.discount+q.rebate,consult:q.unpricedQuantity};
    if(b.action==="manual"){
      o.manual=true;
      if(pos>=0){
        check_(orders[pos].manual&&JSON.stringify(orders[pos].items)===JSON.stringify(o.items)&&orders[pos].phone===o.phone&&orders[pos].name===o.name&&orders[pos].code===o.code&&!!orders[pos].photo===!!b.image,"Número de pedido em uso.");
        return {ok:true,id:b.id};
      }
    }
    if(pos<0){
      if(o.manual&&b.image)o.photo=storePhoto71_(ss,b.id,b.image);
      try{write71_(sh,sh.getLastRow()+1,o,0)}
      catch(err){if(o.photo)photoRange71_(ss,o.id,o.photo.parts).clearContent();throw err}
    }
    else check_(JSON.stringify({...orders[pos],created:o.created})===JSON.stringify(o),"Pedido já utilizado.");
    return {ok:true,id:o.id};
  }
  const o=orders[pos];
  check_(o&&!o.paid,"Pedido não encontrado ou já confirmado.");
  if(b.action==="delete"){if(o.photo)photoRange71_(ss,o.id,o.photo.parts).clearContent();sh.deleteRow(pos+2);return {ok:true};}
  check_(b.action==="confirm"&&["Pix","Débito","Crédito","Dinheiro"].includes(b.payment),"Escolha o pagamento.");
  check_(Number.isSafeInteger(b.total)&&b.total>0&&b.total>=o.total&&(o.consult||o.total===b.total),"Confira o valor recebido.");
  debit_(catalog,o);
  Object.assign(o,{paid:Date.now(),payment:b.payment,total:b.total});
  write71_(sh,pos+2,o,revision+1);
  return {ok:true};
}
function debit_(catalog,o){
  for(const i of o.items){
    const p=catalog.products.find(x=>x.id===i.id);
    check_(p&&Zero71.stockRemaining(p,[],i.size)>=i.quantity,"Estoque insuficiente. Confira a grade.");
    if(p.grade)p.grade[i.size]-=i.quantity;
    if(p.stock!==null)p.stock-=i.quantity;
  }
}
function write71_(sh,n,o,seq){
  const safe=s=>/^\s*[=+\-@]/.test(s)?"'"+s:s;
  const pieces=o.items.map(i=>i.quantity+" × "+i.name+" · "+i.size+" "+i.color+" · "+(i.unit===null?"sob consulta":"R$ "+(i.unit/100).toFixed(2))).join("\n");
  const raw=JSON.stringify(o);
  check_(raw.length<48000,"Divida esse pedido em duas sacolas.");
  sh.getRange(n,1,1,14).setValues([[o.id,new Date(o.created),safe(o.name),"'"+o.phone,pieces,safe(o.code),o.discount/100,o.total/100,o.paid?"Confirmado":o.consult?"Pendente (subtotal)":"Pendente",o.payment||"",o.paid?new Date(o.paid):"",o.paid?2:1,raw,seq]]);
}

"use strict";

var Zero71;
function Endereco71_(s){
  const m=/^https:\/\/([a-zA-Z0-9.-]+)(?::\d+)?(\/[^?#\s]*)?(?:[?#][^\s]*)?$/.exec(s);
  if(!m)throw Error("URL inválida");
  this.href=s;this.hostname=m[1];this.pathname=m[2]||"/";this.protocol="https:";
}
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

  const money = {format:n=>String(n)};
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
      const url = new Endereco71_(text);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch { /* A mensagem abaixo explica os formatos aceitos. */ }
    throw new Error("Escolha uma foto do acervo, envie um arquivo ou informe uma URL HTTPS.");
  }

  function validateVideo(input) {
    const text = textField(input ?? "", 700, false);
    if (!text) return "";
    if (/^(?:assets\/videos\/|api\/videos\/)[a-zA-Z0-9-][a-zA-Z0-9_-]{0,90}\.(?:mp4|webm)$/i.test(text)) return text;
    try {
      const url = new Endereco71_(text);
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
      const url = new Endereco71_(input.trim());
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
  Zero71 = {
    seed, defaults, photos, keys, featuredProduct, assetAttributes, readLocal, writeLocal,
    value, normalize, escape, parseMoney, validate, validateImage, validateVideo, stockValue, stockRemaining, whatsappNumber, inCombo, itemPrice, quote, orderMessage
  };
})();


function storePhoto71_(ss,id,image){
  check_(typeof image==="string"&&image.length<=16777260,"Foto acima de 12 MiB.");
  const head=/^data:image\/(jpeg|png|webp);base64,/.exec(image);
  check_(head,"Use JPEG, PNG ou WebP.");
  const data=image.slice(head[0].length);
  check_(data.length<=16777216&&data.length%4===0&&!/[^A-Za-z0-9+/=]/.test(data),"Arquivo inválido.");
  const sig={jpeg:"/9j/",png:"iVBORw0KGgo",webp:"UklGR"};
  check_(data.startsWith(sig[head[1]]),"O conteúdo da foto não corresponde ao formato.");
  let sheet=ss.getSheetByName("FotosPedidos71");
  if(!sheet){
    sheet=ss.insertSheet("FotosPedidos71");
    sheet.getRange(1,1,1,2).setValues([["Pedido Zero71","Arquivo original"]]);
    sheet.hideSheet();
  }
  check_(sheet.getRange(1,1).getValue()==="Pedido Zero71","Verifique a aba de fotos.");
  const rows=[];
  for(let k=0;k<image.length;k+=38000)rows.push([id,"~"+image.slice(k,k+38000)]);
  const start=sheet.getLastRow()+1,more=start+rows.length-1-sheet.getMaxRows();
  if(more>0)sheet.insertRowsAfter(sheet.getMaxRows(),more);
  sheet.getRange(start,1,rows.length,2).setValues(rows);
  return {parts:rows.length,type:head[1],bytes:data.length/4*3-(data.endsWith("==")?2:data.endsWith("=")?1:0)};
}
function photoRange71_(ss,id,n){
  const sheet=ss.getSheetByName("FotosPedidos71");
  check_(sheet&&sheet.getLastRow()>1,"Anexo não encontrado.");
  const ids=sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues().flat(),start=ids.indexOf(id);
  check_(start>=0&&n>0&&start+n<=ids.length&&ids.slice(start,start+n).every(v=>v===id),"Confira a aba de fotos.");
  return sheet.getRange(start+2,1,n,2);
}
