(() => {
  let key="";
  const configured=/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(window.ZERO71_URL);
  async function call(action,body={}){
    if(!configured)throw Error("Configure a URL /exec em site/config.js.");
    const r=await fetch(window.ZERO71_URL,{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({...body,action,key})});
    const data=await r.json().catch(()=>{throw Error("Confira a implantação e as permissões do Apps Script.")});
    if(data.error)throw Error(data.error);
    return data;
  }
  async function login(role){
    if(!configured)throw Error("Configure a URL /exec em site/config.js.");
    const dlg=document.createElement("dialog");
    dlg.style.cssText="margin:auto;padding:24px;background:#141818;color:white;border:1px solid #536052;border-radius:16px;width:min(92vw,390px)";
    dlg.innerHTML='<form class="admin-fields"><h2>Zero71 Company</h2><label>Chave de '+(role==="admin"?"manutenção":"vendas")+'<input type="password" required autocomplete="off"></label><button class="button button-accent">Entrar</button><p role="status"></p></form>';
    document.body.append(dlg);dlg.showModal();
    const input=dlg.querySelector("input"),button=dlg.querySelector("button");
    return new Promise((resolve,reject)=>{
      dlg.oncancel=()=>reject(Error("Recarregue a página para entrar."));
      dlg.querySelector("form").onsubmit=async e=>{
        e.preventDefault();button.disabled=true;key=input.value.trim();
        try{const data=await call(role);dlg.close();dlg.remove();resolve(data)}
        catch(err){key="";dlg.querySelector("p").textContent=err.message;button.disabled=false}
      };
    });
  }
  window.Sheets71={call,login,setKey:value=>{key=value}};
})();
