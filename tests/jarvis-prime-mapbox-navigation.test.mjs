import assert from "node:assert/strict";
import {createPrimeMapbox,setPrimeMapboxToken} from "../modules/jarvis-prime-mapbox.js";
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
globalThis.requestAnimationFrame=fn=>fn();
let instance,geocodeRequest;
class FakeMap {
  constructor(options){instance=this;this.options=options;this.events={};this.ready=false;setTimeout(()=>{this.ready=true;for(const f of this.events.load||[])f();},5);}
  on(key,callback){(this.events[key]??=[]).push(callback);}
  off(key,callback){this.events[key]=(this.events[key]||[]).filter(f=>f!==callback);}
  loaded(){return this.ready;}
  resize(){}
  stop(){}
  remove(){}
  fitBounds(bounds,options){this.bounds=bounds;this.focusOptions=options;}
  jumpTo(options){this.jump=options;}
}
globalThis.mapboxgl={supported:()=>true,Map:FakeMap};
const fakeResponse={features:[{geometry:{coordinates:[-37.8,-8.4]},properties:{name:"Pernambuco",place_formatted:"Brasil",feature_type:"region",bbox:[-41,-10,-34,-7]}}]};
globalThis.fetch=async url=>{geocodeRequest=new URL(url);return {ok:true,json:async()=>fakeResponse};};
const statuses=[];
const mapbox=createPrimeMapbox({host:{replaceChildren(){}},onStatus:s=>statuses.push(s)});
assert.equal((await mapbox.open()).reason,"TOKEN_MISSING");
assert.equal(setPrimeMapboxToken("pk.abcdefghijklmnopqrstuvwxyz1234567890").ok,true);
const result=await mapbox.focus("Pernambuco, Brasil");
assert.equal(result.ok,true);
assert.equal(result.label,"Pernambuco, Brasil");
assert.equal(mapbox.active,true);
assert.equal(instance.options.projection,"globe");
assert.match(instance.options.style,/satellite/);
assert.equal(geocodeRequest.searchParams.get("q"),"Pernambuco, Brasil");
assert.deepEqual(instance.bounds,[[-41,-10],[-34,-7]]);
assert.match(statuses.at(-1),/Pernambuco/);
globalThis.fetch=async()=>({ok:true,json:async()=>({features:[]})});
assert.equal((await mapbox.focus("Cidade inexistente")).reason,"LOCATION_NOT_FOUND");
const controller=new AbortController();controller.abort();
assert.equal((await mapbox.focus("Recife",{signal:controller.signal})).reason,"CANCELLED");
console.log("PRIME MAPBOX NAVIGATION PASS: simulated map load, actual parsed request parameters, region fit, missing token, failed geocoding, cancellation");
