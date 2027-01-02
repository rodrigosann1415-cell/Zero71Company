(()=>{
"use strict";
document.documentElement.dataset.theme="dark";
const $=id=>document.getElementById(id), money=Zero71.value, esc=Zero71.escape;
const ways=["Pix","Débito","Crédito","Dinheiro"];
const options=ways.map(w=>`<option>${w}</option>`).join("");
$("payment").insertAdjacentHTML("beforeend",options);
const fmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bahia",year:"numeric",month:"2-digit",day:"2-digit"});
const date=t=>fmt.format(t), br=t=>date(t).split("-").reverse().join("/");
const status=o=>o.paid?"Confirmado":"Pendente";
const sum=rows=>rows.reduce((a,o)=>a+o.total,0);
let all=[],filtered=[];
$("month").value=date(Date.now()).slice(0,7);
function chart(title,entries,currency){
  const max=Math.max(1,...entries.map(x=>x[1]));
  return `<article><h3>${title}</h3>${entries.map(([label,n])=>`<div class="split">${esc(label)}<strong>${currency?money(n):n}</strong></div><meter value="${n}" max="${max}"></meter>`).join("")||"Sem movimento"}</article>`;
}
function group(rows,key,val){
  const map=new Map();
  rows.forEach(o=>map.set(key(o),(map.get(key(o))||0)+val(o)));
  return [...map];
}
function order(o){
  return `<details><summary><small>#${o.id.slice(0,8)} ▾</small><span><strong>${esc(o.name)}</strong><small>${br(o.created)} · ${o.phone}</small></span>
    <em class="${o.paid?"paid":""}">${status(o)} ${o.payment||""}</em><b>${money(o.total)}${o.consult&&!o.paid?" + consulta":""}</b></summary>
    <p>${o.paid?"Confirmado em "+br(o.paid):"Aguardando confirmação"} ${o.discount?" · Descontos de "+money(o.discount):""} ${o.code?esc(o.code):""}</p>
    ${o.items.map(i=>`<div class="split">${i.quantity} × ${esc(i.name)} · ${i.size} ${esc(i.color)} <strong>${i.unit===null?"Sob consulta":money(i.unit*i.quantity)}</strong></div>`).join("")}
    <div class="actions"><small>${o.manual?"Balcão":"Vitrine"}</small>${o.photo?`<button data-photo="${o.id}">Ver foto original</button>`:""}<a href="https://wa.me/55${o.phone}" target="_blank" rel="noopener">WhatsApp</a><button data-history="${o.phone}">Histórico do cliente</button></div>
    ${o.paid?"":`<form data-id="${o.id}" class="actions">
    ${o.consult?'<label>Total final em R$<input name="amount" required inputmode="decimal"></label>':""}
    <label>Pago com<select name="pay" required><option value="">Selecione</option>${options}</select></label>
    <button class="primary">Confirmar venda</button><button type="button" class="remove" data-delete="${o.id}">Excluir pedido</button></form>`}</details>`;
}
function render(){
  const get=id=>$(id).value, term=Zero71.normalize(get("search").replace(/^#/,""));
  const rows=all.filter(o=>{
    const d=date(o.paid||o.created);
    return d.startsWith(get("month")) && d>=get("from") && (!get("to")||d<=get("to")) &&
      (!get("state")||status(o)===get("state")) && (!get("payment")||o.payment===get("payment")) &&
      Zero71.normalize([o.name,o.phone,o.id].join(" ")).includes(term);
  }).sort((a,b)=>(b.paid||b.created)-(a.paid||a.created));
  filtered=rows;clients(rows);
  const paid=rows.filter(o=>o.paid), pending=rows.filter(o=>!o.paid), total=sum(paid);
  $("info").textContent=get("to") && get("from")>get("to")?"Confira a ordem das datas.":"Vendas pela data de confirmação e pendências pela data do pedido. Horário da Bahia.";
  $("metrics").innerHTML=[["Faturamento",money(total)],["Vendas",paid.length],["Ticket médio",money(Math.round(total/(paid.length||1)))],["Pendentes",pending.length],["Clientes",new Set(rows.map(o=>o.phone)).size]].map(([k,v])=>`<article>${k}<b>${v}</b></article>`).join("");
  const monthly=!get("month")&&new Set(rows.map(o=>date(o.paid||o.created).slice(0,7))).size>1;
  const series=group(paid,o=>date(o.paid).slice(0,monthly?7:10),o=>o.total).reverse();
  $("graphs").innerHTML=chart(monthly?"Receita por mês":"Receita por dia",series.map(([k,v])=>[k.split("-").reverse().join("/"),v]),true)+chart("Recebimentos",ways.map(w=>[w,sum(paid.filter(o=>o.payment===w))]),true)+chart("Peças mais pedidas",group(rows.flatMap(o=>o.items),i=>i.name,i=>i.quantity).sort((a,b)=>b[1]-a[1]).slice(0,5));
  $("orders").innerHTML=rows.map(order).join("")||"<article>Nenhum pedido com esses filtros.</article>";
}
let loading=false;
async function load(method,body,path="orders"){
  if(loading)return;loading=true;$("orders").inert=true;$("refresh").disabled=true;
  try{
    if(method)await Sheets71.call(method==="PATCH"?"confirm":"delete",body);
    const data=await Sheets71.call("list");
    all=data.orders;
    $("connection").textContent="Google Sheets • Pedidos da loja";
    render();
    await ZeroData.refresh();
  }catch(e){$("connection").textContent=e.message+" Confira os pedidos antes de repetir a operação."}
  finally{loading=false;$("orders").inert=false;$("refresh").disabled=false}
}
$("filters").onsubmit=e=>e.preventDefault();
$("filters").oninput=e=>{
  if(e.target.id==="month")$("from").value=$("to").value="";
  if(["from","to"].includes(e.target.id))$("month").value="";
  render();
};
$("filters").onreset=()=>queueMicrotask(render);
$("refresh").onclick=()=>load();
$("orders").onclick=e=>{
  const d=e.target.dataset;
  if(d.photo)showPhoto(d.photo);
  if(d.history){$("filters").reset();$("search").value=d.history;render();scrollTo(0,0)}
  if(d.delete && confirm("Excluir o pedido pendente, seus dados e a foto anexada?"))load("DELETE",{id:d.delete});
};
$("orders").onsubmit=e=>{
  e.preventDefault();
  const f=e.target,id=f.dataset.id,payment=f.elements.pay.value;
  try{
    const total=f.elements.amount?Zero71.parseMoney(f.elements.amount.value):all.find(o=>o.id===id).total;
    if(!total)throw Error("Informe o valor recebido.");
    if(confirm(`Confirmar ${money(total)} em ${payment} e baixar o estoque?`))load("PATCH",{id,total,payment});
  }catch(e){alert(e.message)}
};
function clients(rows){
 const people=new Map();
 for(const o of rows){
   if(!people.has(o.phone))people.set(o.phone,{name:o.name,n:0,total:0});
   const item=people.get(o.phone);item.n++;if(o.paid)item.total+=o.total;
 }
 $("clients").innerHTML=[...people].map(([phone,p])=>`<article><h3>${esc(p.name)}</h3><p>${phone} · ${p.n} pedido(s)</p><strong>${money(p.total)} em compras confirmadas</strong><div class="actions"><button data-client="${phone}">Ver histórico</button><a href="https://wa.me/55${phone}" target="_blank" rel="noopener">WhatsApp</a></div></article>`).join("")||"Nenhum cliente no período.";
}
$("clients").onclick=e=>{if(e.target.dataset.client){$("filters").reset();$("search").value=e.target.dataset.client;page("orders")}};
function page(key){
 if(key==="admin"&&!ZeroData.snapshot().adminAllowed)return;
 for(const b of $("nav").children){
   const on=b.dataset.page===key;b.setAttribute("aria-pressed",on);
   if(on)$("heading").textContent=b.textContent;
 }
 $("sales").hidden=key==="admin";$("admin").hidden=key!=="admin";
 $("newOrder").hidden=key!=="new";$("reports").hidden=$("csv").hidden=key==="new";
 $("graphs").hidden=key!=="home";$("orders").hidden=key!=="orders";$("clients").hidden=key!=="clients";
 render();scrollTo(0,0);
}
$("nav").onclick=e=>{if(e.target.dataset.page)page(e.target.dataset.page)};
$("csv").onclick=()=>{
 const rows=[["Pedido","Cliente","Telefone","Criação","Situação","Pagamento","Confirmação","Total R$","Origem"],...filtered.map(o=>[o.id,o.name,o.phone,br(o.created),status(o),o.payment||"",o.paid?br(o.paid):"",(o.total/100).toFixed(2).replace(".",","),o.manual?"Balcão":"Vitrine"])];
 const csv=rows.map(r=>r.map(x=>'"'+String(x).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(";")).join("\r\n");
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));a.download="Pedidos-"+date(Date.now())+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
const catalog=()=>ZeroData.snapshot().catalog;
function colors(row,prior=""){
 const product=catalog().products.find(p=>p.id===row.querySelector(".piece").value);
 const select=row.querySelector(".color");
 select.innerHTML=(product?.colors?.length?product.colors:[""]).map(c=>`<option value="${esc(c)}">${esc(c)||"Padrão"}</option>`).join("");
 if([...select.options].some(o=>o.value===prior))select.value=prior;
}
function addLine(i={}){
 const row=document.createElement("div");row.className="line";
 row.innerHTML=`<label>Produto<select required class="piece"><option value="">Escolha uma peça</option>${catalog().products.filter(p=>p.visible).map(p=>`<option value="${p.id}" ${p.stock===0?"disabled":""}>${esc(p.name)} · ${p.stock===0?"Esgotado":Zero71.itemPrice(p,catalog())===null?"Consulta":money(Zero71.itemPrice(p,catalog()))}</option>`).join("")}</select></label>
 <div class="fields"><label>Tamanho<select class="size"><option>P</option><option>M</option><option>G</option><option>GG</option></select></label><label>Cor<select class="color"></select></label><label>Qtd.<input class="qty" type="number" min="1" max="99" required value="1"></label></div>
 <div class="split"><span class="stock"></span><button type="button" class="remove">Remover</button></div>`;
 $("lines").append(row);
 if(i.id){row.querySelector(".piece").value=i.id;row.querySelector(".size").value=i.size;row.querySelector(".qty").value=i.quantity}
 colors(row,i.color);
 row.querySelector(".remove").onclick=()=>{row.remove();if(!$("lines").children.length)addLine();quote()};
}
function entries(){
 return [...$("lines").children].map(row=>{
   const val=c=>row.querySelector("."+c).value;
   return {id:val("piece"),size:val("size"),color:val("color"),quantity:Number(val("qty"))};
 });
}
function quote(){
 const items=entries(),code=$("coupon").value.trim().toUpperCase(),c=catalog();
 const q=Zero71.quote(items,c,code);
 items.forEach((i,n)=>{
  const product=c.products.find(p=>p.id===i.id);
  const stock=product?Zero71.stockRemaining(product,[],i.size):Infinity;
  $("lines").children[n].querySelector(".stock").textContent=Number.isFinite(stock)?"Estoque disponível: "+stock:"";
 });
 const error=code&&!c.coupons?.some(x=>x.code===code)?"Cupom inválido.":q.stockConflicts.length?"Confira o estoque e as cores.":q.rows.length!==items.length?"Selecione as peças.":"";
 $("bill").innerHTML=`<p>Descontos · ${money(q.rebate+q.discount)}</p><strong>${q.unpricedQuantity?"Subtotal":"Total"} · ${money(q.total)}</strong><p>${error||(q.unpricedQuantity?"Defina o valor final ao confirmar.":"")}</p>`;
 return {items,code,total:q.total,error};
}
$("add").onclick=()=>{addLine();quote()};
$("newOrder").oninput=e=>{
 if(e.target.matches(".piece"))colors(e.target.closest(".line"));
 quote();
};
function rebuild(){
 const rows=entries();$("lines").replaceChildren();rows.forEach(addLine);quote();
}
window.addEventListener("catalog71",rebuild);window.addEventListener("revision71",rebuild);
const hint=$("fileinfo").textContent;
let photo="",reading=false,posting=false,requestId=crypto.randomUUID();
function discard(){
 reading=false;
 $("picture").value="";photo="";$("fileinfo").textContent=hint;
 $("preview").removeAttribute("src");$("preview").hidden=$("discard").hidden=true;
}
$("discard").onclick=discard;
$("picture").onchange=async e=>{
 const f=e.target.files[0];photo="";
 if(!f)return discard();
 reading=true;$("preview").hidden=true;$("discard").hidden=false;
 $("fileinfo").textContent="Conferindo a foto…";
 try{
   if(!["image/jpeg","image/png","image/webp"].includes(f.type)||!f.size||f.size>12582912)throw Error("Selecione JPG, PNG ou WebP de até 12 MiB. Para HEIC, exporte em JPEG.");
   const image=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(Error("Falha de leitura."));reader.readAsDataURL(f)});
   const img=new Image();img.src=image;await img.decode();
   if($("picture").files[0]!==f)return;
   photo=image;$("preview").src=image;$("preview").hidden=false;
   $("fileinfo").textContent=img.naturalWidth+" × "+img.naturalHeight+" px • "+(f.size/1048576).toFixed(2)+" MiB • Original sem redução, incluindo metadados.";
 }catch(err){if($("picture").files[0]===f)$("fileinfo").textContent=err.message||"Foto inválida."}
 finally{if(!$("picture").files.length||$("picture").files[0]===f)reading=false}
};
async function showPhoto(id){
 $("connection").textContent="Abrindo foto…";
 try{
   const {image}=await Sheets71.call("photo",{id});
   if(!/^data:image\/(png|jpeg|webp);base64,/.test(image))throw Error("Anexo inválido.");
   $("large").src=$("download").href=image;$("download").download="Zero71-"+id.slice(0,8)+"."+image.split(";")[0].split("/")[1];
   $("viewer").showModal();$("connection").textContent="Foto original";
 }catch(e){$("connection").textContent=e.message}
}
$("viewer").onclose=()=>{$("large").removeAttribute("src");$("download").removeAttribute("href")};
$("newOrder").onsubmit=async e=>{
 e.preventDefault();if(posting)return;
 if(loading){$("feedback").textContent="Aguarde a atualização.";return}
 const f=e.target,out=$("feedback"),{items,total,code,error}=quote();
 const name=$("customer").value.trim(),phone=$("phone").value.replace(/\D/g,"").replace(/^55(?=\d{10,11}$)/,"");
 if(name.length<2||!/^\d{10,11}$/.test(phone))return out.textContent="Confira nome e telefone com DDD.";
 if(error)return out.textContent=error;
 if(reading||($("picture").files.length&&!photo))return out.textContent="Confira a foto ou remova o anexo.";
 if(!confirm("Registrar o pedido de "+name+" como pendente?"))return;
 const controls=[...f.elements];posting=true;$("nav").inert=true;$("refresh").disabled=true;controls.forEach(c=>c.disabled=true);
 out.textContent="Salvando pedido…";
 try{
   const id=requestId;
   const result=await Sheets71.call("manual",{id,name,phone,items,code,total,image:photo});
   if(!result.ok)throw Error("Atualize o Apps Script da loja.");
   requestId=crypto.randomUUID();f.reset();discard();$("lines").replaceChildren();addLine();quote();out.textContent="";
   $("filters").reset();$("search").value=id;page("orders");
   await load();$("connection").textContent="Pedido #"+id.slice(0,8)+" salvo. "+$("connection").textContent;
 }catch(err){out.textContent=err.message+" Se a conexão caiu, confira a aba Pedidos antes de tentar novamente."}
 finally{posting=false;$("nav").inert=false;$("refresh").disabled=false;controls.forEach(c=>c.disabled=false)}
};
ZeroData.ready.then(data=>{
 all=data.orders;$("connection").textContent="Google Sheets • "+(data.adminAllowed?"Administrador":"Equipe de vendas");
 addLine();quote();page(location.hash==="#vendas"?"orders":"home");
});
})();
