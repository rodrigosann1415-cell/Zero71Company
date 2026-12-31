import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import "../server/build.mjs";
const worker=(await import("../dist/server/index.js")).default;
const db=new DatabaseSync(":memory:");
for(const m of ["0000_catalogo","0001_vendas"])db.exec(readFileSync("drizzle/"+m+".sql","utf8"));
const prefix=readFileSync("server/preview.mjs","utf8").split("const DB = ")[1].split("const videos")[0];
const env={ADMIN_EMAIL:"a@example.test",DB:Function("db","return "+prefix)(db)};
async function call(user,path,method="GET",data,expected=200){
 const origin="https://shop.test",headers={origin,"content-type":"application/json"};
 if(user)Object.assign(headers,{"oai-authenticated-user-id":user,"oai-authenticated-user-email":user+"@example.test"});
 const res=await worker.fetch(new Request(origin+"/"+path,{headers,method,body:JSON.stringify(data)}),env);
 const txt=await res.text();
 assert.equal(res.status,expected,txt.slice(0,200));
 if(res.headers.get("content-type")?.includes("json"))return JSON.parse(txt);
}
await call("","api/orders","GET",undefined,403);
await call("a","api/settings","PUT",{email:"v@example.test",endpoint:"",token:""});
await call("v","vendas.html");
await call("v","painel.html","GET",undefined,403);
await call("v","api/settings","GET",undefined,403);
await call("v","api/catalog","PUT",{},403);
let {catalog,revision}=await call("a","api/catalog");
catalog.products[0].grade={M:4};
catalog.products[0].colors=["Azul"];
catalog.coupons=[{code:"TESTE",percent:10}];
await call("a","api/catalog","PUT",{catalog,revision});
const b={name:"Cliente teste",items:[{id:"preta-branca",quantity:1,size:"M",color:"Azul"}],phone:"71900000000",code:"TESTE",total:8091,id:crypto.randomUUID()};
await call("","api/orders","POST",{...b,total:1},409);
await call("","api/orders","POST",b);
await call("","api/orders","DELETE",b,403);
await call("v","api/orders","DELETE",b);
for(const payment of ["Pix","Dinheiro","Crédito","Débito"]){
 b.id=crypto.randomUUID();
 await call("","api/orders","POST",b);
 await call("","api/orders","POST",b);
 await call("v","api/orders","PATCH",{...b,payment});
 await call("v","api/orders","PATCH",{...b,payment},409);
 await call("v","api/orders","DELETE",b,409);
}
assert.equal((await call("v","api/orders")).orders.length,4);
assert.equal((await call("","api/catalog")).catalog.products[0].grade.M,0);
await call("","api/orders","POST",{...b,id:crypto.randomUUID()},409);
console.log("OK");
