(() => {
  const admin=location.pathname.endsWith("/painel.html");
  let state={catalog:Zero71.seed,revision:0,mode:"connecting",adminAllowed:false};
  function update(data){
    state={catalog:Zero71.validate(data.catalog),revision:data.revision,mode:"online",adminAllowed:admin};
    return state;
  }
  async function refresh(){
    try{return update(await (admin?Sheets71.login("admin"):Sheets71.call("catalog")))}
    catch(err){
      state={...state,mode:"unavailable",adminAllowed:false};
      const notice=document.createElement("p");
      notice.style.cssText="padding:14px;background:#ffd970;color:#161616;text-align:center";
      notice.textContent=admin?err.message:"Catálogo temporariamente indisponível. Atualize a página antes de comprar.";
      document.body.prepend(notice);
      return state;
    }
  }
  async function publish(catalog,revision){
    return update(await Sheets71.call("save",{catalog:Zero71.validate(catalog),revision}));
  }
  window.ZeroData={ready:refresh(),snapshot:()=>state,refresh,publish};
})();
