import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createPrimeMonitor,findMonitorSources,monitorVideoUrl,playbackStatus,MAX_MONITOR_PLAYERS} from "../modules/jarvis-prime-monitor.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("prime.html"),css=read("modules/ultron-prime.css");
assert.ok(findMonitorSources("").length>=53);
assert.ok(findMonitorSources("China").some(x=>x.city==="Xangai"));
assert.ok(findMonitorSources("Japão").some(x=>x.id==="fuji-city-panorama"));
assert.ok(findMonitorSources("Jerusalém").length>=2);
assert.equal(playbackStatus(1),"playing");
assert.equal(playbackStatus(0),"failed");
assert.equal(playbackStatus(3),"buffering");
assert.equal(monitorVideoUrl(findMonitorSources("China")[0],"https://site.example"),null);
for(const c of findMonitorSources("").filter(c=>c.embedId)){
  const url=new URL(monitorVideoUrl(c,"https://site.example"));
  assert.equal(url.hostname,"www.youtube-nocookie.com");
  assert.equal(url.searchParams.get("autoplay"),"0");
}
assert.match(css,/min-height:200px;min-width:200px/);
assert.match(css,/prime-monitor-open \.prime-world\{position:fixed;inset:0/);

// Minimal DOM double: exercise the actual monitor controller with independent
// embedded-player event callbacks; this is not a live provider/browser test.
class Element {
  constructor(tag="div"){this.tag=tag;this.children=[];this.listeners={};this.dataset={};this.value="";this.hidden=false;this.parent=null;this.className="";this.textContent="";this.classList={add(){},remove(){},contains(){return false;}};}
  get isConnected(){return !!this.parent;}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes);}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
  removeAttribute(n){delete this[n];}
  addEventListener(n,f){this.listeners[n]=f;}
  click(){this.listeners.click?.();}
}
const ids=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const doc={getElementById:id=>ids.get(id),createElement:tag=>new Element(tag),addEventListener(){},head:new Element()};
globalThis.document=doc;
const players=[];
class Player{
  constructor(iframe,{events}){this.iframe=iframe;this.events=events;this.destroyed=false;players.push(this);}
  destroy(){this.destroyed=true;}
}
const monitor=createPrimeMonitor({root:doc,origin:"https://site.example",loadPlayer:async()=>({Player})});
const el=id=>ids.get(id);
const flush=()=>new Promise(r=>setImmediate(r));
const addFirst=()=>{const b=el("world-camera-list").children.flatMap(c=>c.children.flatMap(c=>c.children)).find(c=>c.tag==="button"&&!c.disabled&&c.textContent==="Adicionar");assert.ok(b);b.click();};
try {
  monitor.open("Brasil");
  for(let i=0;i<MAX_MONITOR_PLAYERS;i++)addFirst();
  await flush();
  assert.equal(players.length,MAX_MONITOR_PLAYERS);
  addFirst();await flush();assert.equal(players.length,MAX_MONITOR_PLAYERS);
  players[0].events.onReady();players[0].events.onStateChange({data:1});
  players[1].events.onReady();players[1].events.onStateChange({data:1});
  assert.equal(monitor.counts().playing,2);assert.equal(el("world-camera-grid").children.length,MAX_MONITOR_PLAYERS);
  players[0].events.onError({data:150});
  assert.equal(monitor.counts().playing,1);assert.equal(el("world-camera-grid").children.length,MAX_MONITOR_PLAYERS-1);assert.ok(players[0].destroyed);
  players[0].events.onStateChange({data:1});assert.equal(monitor.counts().playing,1);
  players[1].events.onStateChange({data:0});
  assert.equal(monitor.counts().playing,0);assert.equal(monitor.counts().failed,2);
  monitor.close();assert.equal(el("world-camera-grid").children.length,0);assert.ok(players.every(p=>p.destroyed));
}finally{monitor.close();}
console.log("PRIME MONITOR PASS: independent players, no autoplay, limit, observed playback, provider failure removal, cleanup");
