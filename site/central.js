(()=>{
 document.documentElement.dataset.theme="dark";
 const el=id=>document.getElementById(id);
 let state,finish;
 const ready=new Promise(resolve=>finish=resolve);
 function update(data,admin){
   state={catalog:Zero71.validate(data.catalog),revision:data.revision,adminAllowed:admin,mode:"online"};
   return state;
 }
 window.ZeroData={ready,snapshot:()=>state,
   async refresh(){
     const old=state;
     const data=await Sheets71.call(old.adminAllowed?"admin":"catalog");
     if(state!==old||data.revision===old.revision)return state;
     update(data,old.adminAllowed);
     window.dispatchEvent(new Event("revision71"));
     return state;
   },
   async publish(catalog,revision){
     const result=update(await Sheets71.call("save",{catalog,revision}),true);
     window.dispatchEvent(new Event("catalog71"));
     return result;
   }
 };
 el("role").value=location.hash==="#vendas"?"list":"admin";
 el("access").oncancel=e=>e.preventDefault();
 el("access").showModal();
 el("exit").onclick=()=>{Sheets71.setKey("");location.reload()};
 el("signin").onsubmit=async e=>{
   e.preventDefault();
   const btn=e.target.querySelector("button"),admin=el("role").value==="admin";
   btn.disabled=true;el("err").textContent="Conectando…";
   Sheets71.setKey(el("secret").value.trim());
   try{
     const orders=await Sheets71.call("list");
     update(await Sheets71.call(admin?"admin":"catalog"),admin);
     el("secret").value="";el("access").close();el("office").hidden=false;
     el("manage").hidden=!admin;
     finish({...state,orders:orders.orders});
   }catch(err){Sheets71.setKey("");el("err").textContent=err.message}
   finally{btn.disabled=false}
 };
})();
