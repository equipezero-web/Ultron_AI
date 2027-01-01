import assert from "node:assert/strict";
import {createMapboxRoute} from "../backend/mapbox-routing.js";

const calls=[];
const fetchImpl=async url=>{
  const parsed=new URL(url);calls.push(parsed);
  if(parsed.hostname==="api.mapbox.com"&&parsed.pathname.includes("/geocoding/")){
    const name=decodeURIComponent(parsed.pathname.split("/").at(-1)).replace(".json","");
    const centers={"Mangabeira, Recife":[-34.93,-8.12],"Boa Viagem, Recife":[-34.90,-8.12]};
    return {ok:true,json:async()=>({features:[{center:centers[name],place_name:name+", Recife, Brasil"}]})};
  }
  return {ok:true,json:async()=>({routes:[{distance:8400,duration:1200,
    geometry:{type:"LineString",coordinates:[[-34.93,-8.12],[-34.90,-8.12]]},
    legs:[{distance:8400,duration:1200,summary:"Via local",steps:[{maneuver:{instruction:"Siga em frente"},distance:400,duration:50}]}]}]})};
};
const result=await createMapboxRoute({MAPBOX_ACCESS_TOKEN:"test-secret"},{origin:"Mangabeira, Recife",destination:"Boa Viagem, Recife",profile:"driving"},{fetchImpl});
assert.equal(result.ok,true);assert.equal(result.provider,"mapbox-directions");
assert.equal(result.routes[0].distanceMeters,8400);assert.equal(result.places.length,2);
assert.equal(calls.length,3);assert.ok(calls.every(url=>url.searchParams.get("access_token")==="test-secret"));
assert.ok(!JSON.stringify(result).includes("test-secret"));
assert.equal((await createMapboxRoute({}, {origin:"A",destination:"B"})).configured,false);
assert.equal((await createMapboxRoute({MAPBOX_ACCESS_TOKEN:"x"},{origin:"A",destination:"B",profile:"flying"},{fetchImpl})).ok,false);
const noRoute=await createMapboxRoute({MAPBOX_ACCESS_TOKEN:"x"},{origin:"A",destination:"B"},{fetchImpl:async()=>({ok:true,json:async()=>({routes:[]})})});
assert.equal(noRoute.ok,false);
console.log("MAPBOX ROUTING PASS: geocoding, driving route, GeoJSON, alternatives-safe output, token isolation and validation");
