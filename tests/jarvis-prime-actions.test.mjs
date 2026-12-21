import assert from "node:assert/strict";
import {classifyPrimeAction,formatGatewayDiagnostics,GATEWAY_DIAGNOSTIC_QUERY} from "../modules/jarvis-prime-actions.js";
import {findPublicCameras} from "../modules/jarvis-public-world-cameras-model.js";
import {isProviderDiagnosticsIntent} from "../backend/provider-diagnostics.js";
const map=(loc,zoom=false)=>({type:"globe",provider:"mapbox",location:loc,zoom});
for(const [input,output] of [
 ["Jarvis, abre o satélite em Pernambuco, Brasil",map("Pernambuco, Brasil")],
 ["Abrir o satélite, num estado de Pernambuco, Brasil",map("Pernambuco, Brasil")],
 ["Pode abrir o Mapbox em Recife?",map("Recife")],
 ["Mostre Pernambuco no satélite",map("Pernambuco")],
 ["Aproxime Recife",map("Recife",true)],
 ["Abra o globo",{type:"globe"}],
 ["Quero visualizar a Terra 3D",{type:"globe"}],
 ["Abra todas as câmeras",{type:"cameras",search:""}],
 ["Mostre as câmeras de Tóquio, Japão",{type:"cameras",search:"Tóquio, Japão"}],
 ["Quais são as gateways que estão online?",{type:"gateways"}],
 ["Qual o status dos provedores de IA?",{type:"gateways"}],
 ["Feche as câmeras",{type:"close-world"}],
 ["Como abrir o mapa?",null],
 ["Não abra o satélite",null],
 ["Mostre a câmera do meu celular",null],
 ["Abra câmeras privadas",null],
 ["Quero criar um site sobre o globo terrestre",null],
 ["Qual câmera é melhor para fotografar?",null],
 ["Me explique como funciona um satélite",null]
])assert.deepEqual(classifyPrimeAction(input),output,input);
assert.ok(isProviderDiagnosticsIntent(GATEWAY_DIAGNOSTIC_QUERY));
assert.ok(findPublicCameras({search:"Tóquio, Japão"}).length);
assert.ok(findPublicCameras({search:"USA"}).length);
assert.ok(findPublicCameras({search:"Jerusalém"}).length);
assert.ok(findPublicCameras({search:"China"}).length);
assert.equal(formatGatewayDiagnostics({text:"Todos online"}),null);
const text=formatGatewayDiagnostics({providerDiagnostics:{sharedStorage:true,windowMinutes:15,providers:[
 {provider:"groq",state:"sucesso observado",lastObservedAt:"2026-12-21T00:00:00Z"},{provider:"gemini",state:"sem observações"}
]}});
assert.match(text,/groq: sucesso observado/);assert.match(text,/gemini: sem observações/);
assert.match(text,/não garante/);assert.match(text,/Nenhum teste ativo/);
console.log("PRIME ACTIONS PASS: geospatial commands, camera filters, provider observations, fail-closed scope");
