import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeWindyWebcams,fetchWindyScope,handleWindyWebcams} from "../backend/windy-webcams.js";
import {safeWindyUrl,scopeFromSearch,windyScope} from "../modules/jarvis-windy-scopes.js";
import {validateWindyCard} from "../modules/jarvis-prime-windy.js";
const now=Date.now(),updated=new Date(now-60000).toISOString();
const key="test-only-do-not-deploy";
const image="https://images-webcams.windy.com/example/current/preview.jpg?token=sample%2Bsignature";
const fixture={webcamId:42,status:"active",title:"Public ocean view",lastUpdatedOn:updated,
 categories:[{id:"beach"}],images:{current:{preview:image}},location:{city:"Fuji",country:"Japan",country_code:"JP"},
 urls:{detail:"https://www.windy.com/webcams/42"},player:{live:"https://webcams.windy.com/webcams/public/42"}};
const mockPayload={webcams:[fixture,{...fixture,webcamId:43,status:"inactive"},{...fixture,webcamId:44,lastUpdatedOn:new Date(now-3*3600000).toISOString()},
 {...fixture,webcamId:45,images:{current:{preview:"https://malicious.example/img"}}},{...fixture,webcamId:46,categories:[{id:"traffic"}]},{...fixture,webcamId:47,categories:[{id:"beach"},{id:"airport"}]},{...fixture,webcamId:48,urls:{detail:"https://windy.com.evil.example/foo"}}]};
const normalized=normalizeWindyWebcams(mockPayload,now,"jp");
assert.equal(normalized.webcams.length,1);assert.equal(normalized.webcams[0].image,image);
assert.equal(normalized.webcams[0].id,"42");
assert.equal(safeWindyUrl("https://windy.com.evil.test/img"),null);
assert.equal(safeWindyUrl("https://user@windy.com/image.jpg"),null);
assert.equal(scopeFromSearch("Tóquio, Japão").id,"tokyo");
assert.equal(scopeFromSearch("Pernambuco, Brasil").id,"recife");
assert.equal(scopeFromSearch("minha câmera"),null);
assert.equal(windyScope("invalid"),null);
assert.equal(validateWindyCard(normalized.webcams[0],now).image,image);
assert.equal(validateWindyCard({...normalized.webcams[0],lastUpdatedOn:new Date(now-3*3600000).toISOString()},now),null);
let calls=0;
const fetchFn=async(url,opts)=>{
  calls++;const u=new URL(url);
  assert.equal(u.origin,"https://api.windy.com");
  assert.equal(u.pathname,"/webcams/api/v3/webcams");
  assert.equal(opts.headers["x-windy-api-key"],key);
  assert.equal(opts.redirect,"manual");
  assert.equal(u.searchParams.get("limit"),"32");
  assert.match(u.searchParams.get("include"),/images/);
  assert.ok(!u.href.includes(key));
  return Response.json(mockPayload);
};
const success=await fetchWindyScope({WINDY_API_KEY:key},"jp",{fetchFn,now});assert.equal(success.status,200);
assert.ok(!JSON.stringify(success).includes(key));assert.equal(success.body.webcams[0].image,image);
const rejected=await fetchWindyScope({WINDY_API_KEY:key},"jp",{fetchFn:async()=>new Response("",{status:403}),now});
assert.equal(rejected.body.reason,"KEY_REJECTED");assert.equal(rejected.body.providerStatus,403);
assert.equal((await fetchWindyScope({WINDY_API_KEY:key},"jp",{fetchFn:async()=>new Response("",{status:400}),now})).body.reason,"PROVIDER_QUERY_REJECTED");
assert.equal((await fetchWindyScope({WINDY_API_KEY:key},"jp",{fetchFn:async()=>Response.json({unexpected:true}),now})).body.reason,"PROVIDER_SCHEMA_INVALID");
assert.equal((await fetchWindyScope({},"jp",{fetchFn,now})).body.reason,"KEY_MISSING");
const before=calls;
const route="https://worker.example/api/world/windy-webcams?scope=jp";
const options={fetchFn,cache:null};
const makeReq=(url=route,origin="https://equipezero-web.github.io")=>new Request(url,{headers:{Origin:origin}});
const wrongOrigin=await handleWindyWebcams(makeReq(route,"https://foreign.example"),{WINDY_API_KEY:key},null,options);
assert.equal(wrongOrigin.status,403);
const invalid=await handleWindyWebcams(makeReq(route.replace("scope=jp","scope=unknown")),{WINDY_API_KEY:key},null,options);assert.equal(invalid.status,400);
assert.equal(calls,before);
const results=await Promise.all([
 handleWindyWebcams(makeReq(route+"&cachebuster=111"),{WINDY_API_KEY:key},null,options),
 handleWindyWebcams(makeReq(route+"&cachebuster=222"),{WINDY_API_KEY:key},null,options)
]);
assert.equal(calls,before+1);
for(const r of results){assert.equal(r.status,200);assert.equal(r.headers.get("Access-Control-Allow-Origin"),"https://equipezero-web.github.io");assert.ok(!(await r.text()).includes(key));}
await handleWindyWebcams(makeReq(route+"&cachebuster=333"),{WINDY_API_KEY:key},null,options);assert.equal(calls,before+1);
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
assert.match(read("backend/worker.js"),/\/api\/world\/windy-webcams/);
assert.match(read("prime.html"),/Windy.com/);
assert.doesNotMatch(read("modules/jarvis-prime-windy.js"),/x-windy-api-key/);
console.log("PRIME WINDY PASS: bounded scopes, recent active images, safe URLs, credential isolation, rejection status, request coalescing and cache");
