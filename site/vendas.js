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
let all=[];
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
    <div class="actions"><a href="https://wa.me/55${o.phone}" target="_blank" rel="noopener">WhatsApp</a><button data-history="${o.phone}">Histórico do cliente</button></div>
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
  const paid=rows.filter(o=>o.paid), pending=rows.filter(o=>!o.paid), total=sum(paid);
  $("info").textContent=get("to") && get("from")>get("to")?"Confira a ordem das datas.":"Vendas pela data de confirmação e pendências pela data do pedido. Horário da Bahia.";
  $("metrics").innerHTML=[["Faturamento",money(total)],["Vendas",paid.length],["Ticket médio",money(Math.round(total/(paid.length||1)))],["Pendentes",pending.length],["Clientes",new Set(rows.map(o=>o.phone)).size]].map(([k,v])=>`<article>${k}<b>${v}</b></article>`).join("");
  const monthly=!get("month")&&new Set(rows.map(o=>date(o.paid||o.created).slice(0,7))).size>1;
  const series=group(paid,o=>date(o.paid).slice(0,monthly?7:10),o=>o.total).reverse();
  $("graphs").innerHTML=chart(monthly?"Receita por mês":"Receita por dia",series.map(([k,v])=>[k.split("-").reverse().join("/"),v]),true)+chart("Recebimentos",ways.map(w=>[w,sum(paid.filter(o=>o.payment===w))]),true)+chart("Peças mais pedidas",group(rows.flatMap(o=>o.items),i=>i.name,i=>i.quantity).sort((a,b)=>b[1]-a[1]).slice(0,5));
  $("orders").innerHTML=rows.map(order).join("")||"<article>Nenhum pedido com esses filtros.</article>";
}
async function load(method,body,path="orders"){
  try{
    if(method){
      const res=await fetch("api/"+path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if(!res.ok)throw Error((await res.json()).error);
    }
    const res=await fetch("api/orders",{cache:"no-store"});
    const data=await res.json();
    if(!res.ok)throw Error(data.error);
    all=data.orders;
    $("sync").hidden=!data.connected;
    $("connection").textContent=data.connected?`Google Sheets · ${data.waiting} alterações a sincronizar`:"Google Sheets aguardando configuração. Os pedidos ficam salvos no site.";
    render();
  }catch(e){alert(e.message||"Não foi possível atualizar.")}
}
$("filters").onsubmit=e=>e.preventDefault();
$("filters").oninput=e=>{
  if(e.target.id==="month")$("from").value=$("to").value="";
  if(["from","to"].includes(e.target.id))$("month").value="";
  render();
};
$("filters").onreset=()=>queueMicrotask(render);
$("refresh").onclick=()=>load();
$("sync").onclick=()=>load("POST",{},"sync");
$("orders").onclick=e=>{
  const d=e.target.dataset;
  if(d.history){$("filters").reset();$("search").value=d.history;render();scrollTo(0,0)}
  if(d.delete && confirm("Excluir o pedido pendente e seus dados de cliente?"))load("DELETE",{id:d.delete});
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
load();
