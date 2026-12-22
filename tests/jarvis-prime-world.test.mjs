import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {classifyPrimeWorldIntent} from "../modules/jarvis-prime-world.js";
import {PUBLIC_WORLD_CAMERAS,findPublicCameras,publicCameraEmbed} from "../modules/jarvis-public-world-cameras-model.js";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const html=read("prime.html"),css=read("modules/ultron-prime.css"),js=read("modules/ultron-prime.js"),world=read("modules/jarvis-prime-world.js");
assert.deepEqual(classifyPrimeWorldIntent("Jarvis, abra o globo terrestre"),{type:"globe"});
assert.deepEqual(classifyPrimeWorldIntent("Quero visualizar a Terra 3D"),{type:"globe"});
assert.deepEqual(classifyPrimeWorldIntent("Mostre as câmeras mundiais"),{type:"cameras",search:""});
assert.deepEqual(classifyPrimeWorldIntent("Jarvis, mostre a câmera de Recife"),{type:"cameras",search:"Recife"});
assert.deepEqual(classifyPrimeWorldIntent("Quero criar um site sobre o globo terrestre"),null);
assert.deepEqual(classifyPrimeWorldIntent("Qual câmera é melhor para uma foto?"),null);
assert.ok(PUBLIC_WORLD_CAMERAS.length>=10);
assert.ok(findPublicCameras({search:"Recife"}).some(x=>x.city==="Recife"));
const playable=PUBLIC_WORLD_CAMERAS.find(c=>publicCameraEmbed(c));
assert.ok(playable);
assert.match(publicCameraEmbed(playable),/^https:\/\/www\.youtube-nocookie\.com\/embed\//);
for(const id of ["world-globe-open","world-cameras-open","prime-world","world-globe-stage",
  "world-camera-list","world-camera-search","world-camera-stop","world-camera-grid","world-close"]){
  assert.match(html,new RegExp('id="'+id+'"'));
}
assert.match(js,/world=createPrimeWorld\(\)/);
assert.match(js,/world\?\.openFromMessage\(message,\{signal:controller\.signal,intent\}\)/);
assert.match(css,/\.prime-world\[hidden\]/);
assert.match(css,/@media\(max-width:840px\)/);
assert.match(world,/Globe\(\)\(stage\)/);
assert.match(world,/new ResizeObserver/);
assert.match(world,/createPrimeMonitor\(\{windy:createPrimeWindy\(\)\}\)/);
assert.match(world,/monitor\.close\(\)/);
assert.match(world,/monitor\.open\(\)/);
assert.doesNotMatch(world,/getUserMedia\s*\(|RTCPeerConnection|\.innerHTML\s*=/);
assert.doesNotMatch(world,/fetch\s*\(/);
console.log("PRIME WORLD PASS: lazy globe, native Prime controls, scoped catalog, multi-player monitoring and truthful player status");


await import("./jarvis-prime-monitor.test.mjs");


await import("./jarvis-windy-webcams.test.mjs");
