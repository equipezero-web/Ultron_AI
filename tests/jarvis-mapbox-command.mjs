import assert from "node:assert/strict";
import {parseMapboxRouteIntent} from "../modules/jarvis-mapbox-routing.js";
assert.deepEqual(parseMapboxRouteIntent("J.A.R.V.I.S., trace uma rota de Mangabeira até Boa Viagem"),{
  origin:"mangabeira",destination:"boa viagem",profile:"driving"
});
assert.equal(parseMapboxRouteIntent("trace uma rota de Mangabeira até Boa Viagem a pé").profile,"walking");
assert.equal(parseMapboxRouteIntent("crie uma rota de Recife para Olinda de bicicleta").profile,"cycling");
assert.equal(parseMapboxRouteIntent("abra o globo em Pernambuco"),null);
assert.equal(parseMapboxRouteIntent("trace uma rota de A até B"),null);
console.log("MAPBOX COMMAND PASS: Portuguese route intent, profile selection and non-route rejection");
