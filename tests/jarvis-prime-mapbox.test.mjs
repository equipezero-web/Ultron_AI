import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getPrimeMapboxToken,setPrimeMapboxToken} from "../modules/jarvis-prime-mapbox.js";\nimport {classifyPrimeAction} from "../modules/jarvis-prime-actions.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const js=read("modules/jarvis-prime-mapbox.js"),world=read("modules/jarvis-prime-world.js"),html=read("prime.html"),css=read("modules/ultron-prime.css");
const store=new Map();
const storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
assert.equal(getPrimeMapboxToken(storage),"");
assert.equal(setPrimeMapboxToken("sk.secretShouldNotBeAccepted",storage).ok,false);
assert.equal(setPrimeMapboxToken("pk.short",storage).ok,false);
const token="pk.abcdefghijklmnopqrstuvwxyz1234567890";
assert.deepEqual(setPrimeMapboxToken(token,storage),{ok:true});
assert.equal(getPrimeMapboxToken(storage),token);
assert.equal(store.get("jarvis_mapbox_pk_v1"),token);
assert.match(js,/projection:"globe"/);\nassert.match(js,/async function route\\(origin,destination/);\nassert.match(js,/api\\.mapbox\\.com\\/directions\\/v5\\/mapbox\\/);\nassert.match(js,/jarvis-prime-route-line/);\nassert.match(js,/fitBounds\\(\\[\\[west,south\\],\\[east,north\\]\\]/);\nconst routeIntent=classifyPrimeAction("J.A.R.V.I.S., trace uma rota de Mangabeira até Boa Viagem");\nassert.deepEqual(routeIntent,{type:"route",provider:"mapbox",origin:"Mangabeira",destination:"Boa Viagem",profile:"driving"});\nassert.equal(classifyPrimeAction("trace uma rota de Mangabeira até Boa Viagem a pé").profile,"walking");\nassert.equal(classifyPrimeAction("crie uma rota de Recife para Olinda de bicicleta").profile,"cycling");\nassert.equal(classifyPrimeAction("como funciona uma rota de Recife até Olinda"),null);
assert.match(js,/satellite-streets-v12/);
assert.match(js,/mapbox-gl-js\/v/);
assert.match(js,/instance\.touchZoomRotate\?\.disableRotation/);
assert.match(world,/getPrimeMapboxToken\(\)/);
assert.match(world,/setPrimeMapboxToken\(input\.value\)/);
assert.match(world,/mapbox\.reset\(\)/);
for(const id of ["world-mapbox-stage","world-globe-mapbox","world-globe-standard","world-mapbox-token","world-mapbox-save","world-mapbox-setup"]){
 assert.match(html,new RegExp('id="'+id+'"'));
}
assert.match(css,/\.world-globe-stage\[hidden\]\{display:none!important\}/);
assert.doesNotMatch(js,/sk\.\w+|innerHTML\s*=/);
console.log("PRIME MAPBOX PASS: shared public token, no secret tokens, projection globe, satellite, native UI");
