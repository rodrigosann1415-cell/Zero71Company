// Vincule a uma planilha privada pelo menu Extensões > Apps Script.
function configurar() {
  const props=PropertiesService.getScriptProperties();
  const book=SpreadsheetApp.getActiveSpreadsheet();
  if (!book.getSheetByName("Pedidos")) throw Error("Verifique a aba Pedidos.");
  props.setProperty("PLANILHA",book.getId());
  if (!props.getProperty("CHAVE")) props.setProperty("CHAVE",Utilities.getUuid()+Utilities.getUuid());
}
function doPost(e) {
  const props=PropertiesService.getScriptProperties();
  const body=JSON.parse(e.postData.contents);
  const reply=ok=>ContentService.createTextOutput(JSON.stringify({ok})).setMimeType(ContentService.MimeType.JSON);
  if(!body.token || body.token!==props.getProperty("CHAVE") || !Array.isArray(body.orders) || body.orders.length>40)return reply(false);
  const lock=LockService.getScriptLock();
  lock.waitLock(15000);
  try{
    const sheet=SpreadsheetApp.openById(props.getProperty("PLANILHA")).getSheetByName("Pedidos");
    const index=sheet.getDataRange().getValues();
    const literal=s=>/^\s*[=+\-@]/.test(s)?"'"+s:s;
    for (const o of body.orders){
      const i=index.findIndex(row=>row[0]===o.id);
      if(i>=0 && Number(index[i][11])>=o.version)continue;
      const line=i>=0?i+1:sheet.getLastRow()+1;
      const row=o.deleted?[o.id,"","","","","","","","Excluído","","",o.version]:
        [o.id,new Date(o.created),literal(o.name),"'"+o.phone,
          o.items.map(p=>p.quantity+" × "+p.name+" · "+p.size+" "+p.color+" · "+(p.unit===null?"sob consulta":(p.unit/100).toFixed(2))).join("\n"),
          literal(o.code),o.discount/100,o.total/100,o.paid?"Confirmado":o.consult?"Pendente (subtotal)":"Pendente",o.payment||"",o.paid?new Date(o.paid):"",o.version];
      sheet.getRange(line,1,1,12).setValues([row]);
      sheet.getRange(line,7,1,2).setNumberFormat('"R$" #,##0.00');
      for(const col of [2,11])sheet.getRange(line,col).setNumberFormat("dd/mm/yyyy hh:mm");
    }
    SpreadsheetApp.flush();
    return reply(true);
  } finally {lock.releaseLock()}
}
