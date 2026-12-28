import {findPublicCameras,publicCameraEmbed,normalizeCameraText,WORLD_CAMERAS_CATALOGS} from "./jarvis-public-world-cameras-model.js?v=1.5.1";

// Curated, public scenic sources. No IP-camera discovery, proxying or access-control bypass.
// USGS source pages explicitly label the stills public domain. A downloaded still
// does not prove its capture time; the UI distinguishes image receipt from video.
const extras=Object.freeze([
  {id:"usgs-kilauea-west",name:"Kīlauea · cratera oeste",city:"Havaí",country:"Estados Unidos",publisher:"USGS",sourceUrl:"https://www.usgs.gov/media/webcams/v1cam-kilauea-volcano-hawaii-west-halemaumau-crater",image:"https://volcanoes.usgs.gov/observatories/hvo/cams/V1cam/images/M.jpg"},
  {id:"usgs-kilauea-east",name:"Kīlauea · cratera leste",city:"Havaí",country:"Estados Unidos",publisher:"USGS",sourceUrl:"https://www.usgs.gov/media/webcams/v2cam-kilauea-volcano-hawaii-east-halemaumau-crater",image:"https://volcanoes.usgs.gov/cams/V2cam/images/M.jpg"},
  {id:"usgs-kilauea-video",name:"Kīlauea · transmissão USGS",city:"Havaí",country:"Estados Unidos",publisher:"USGS",sourceUrl:"https://www.usgs.gov/volcanoes/kilauea/v1cam-kilauea-volcano-hawaii-west-halemaumau-crater",embedId:"tk0tfYDxrUA"},
  {id:"fuji-city-panorama",name:"Monte Fuji · panorâmica",city:"Fuji",country:"Japão",publisher:"愛犬セロ君",sourceUrl:"https://www.youtube.com/watch?v=ZzjVtXdSZxs",embedId:"ZzjVtXdSZxs"}
].map(Object.freeze));
export const MAX_MONITOR_PLAYERS=12;
export function findMonitorSources(query=""){
  const aliases={usa:"estados unidos",eua:"estados unidos",japan:"japao"};
  const term=normalizeCameraText(query),q=aliases[term]||term;
  return [...findPublicCameras({search:query}),...extras.filter(c=>normalizeCameraText([c.name,c.city,c.country,c.publisher].join(" ")).includes(q))];
}
export function monitorVideoUrl(camera,origin){
  const extra=extras.find(c=>c===camera&&c.embedId);
  const raw=extra?"https://www.youtube-nocookie.com/embed/"+extra.embedId:findPublicCameras().includes(camera)?publicCameraEmbed(camera):null;
  if(!raw)return null;
  const url=new URL(raw);
  // Playback begins muted only after the user explicitly starts the mosaic.
  // Provider restrictions and browser autoplay policies can still block a feed.
  url.searchParams.set("autoplay","1");
  url.searchParams.set("mute","1");
  url.searchParams.set("enablejsapi","1");
  url.searchParams.set("playsinline","1");
  url.searchParams.set("origin",origin);
  return url.href;
}
export function playbackStatus(code){
  return ({1:"playing",2:"paused",3:"buffering",0:"failed",5:"ready","-1":"ready"})[code]||"ready";
}
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const button=(label,fn)=>{const b=make("button","monitor-button",label);b.type="button";b.addEventListener("click",fn);return b;};
const link=(camera)=>{const a=make("a","monitor-link","Fonte ↗");a.href=camera.sourceUrl;a.target="_blank";a.rel="noopener noreferrer";return a;};
let apiPromise=null;
function loadAPI(){
  if(globalThis.YT?.Player)return Promise.resolve(globalThis.YT);
  if(apiPromise)return apiPromise;
  apiPromise=new Promise((resolve,reject)=>{
    const script=make("script");script.src="https://www.youtube.com/iframe_api";script.async=true;
    const done=(err)=>{clearInterval(poll);clearTimeout(timer);if(err){script.remove();reject(err);}else resolve(globalThis.YT);};
    const poll=setInterval(()=>{if(globalThis.YT?.Player)done();},100);
    const timer=setTimeout(()=>done(Error("API indisponível")),12000);
    script.onerror=()=>done(Error("API indisponível"));
    document.head.append(script);
  }).catch(e=>{apiPromise=null;throw e;});
  return apiPromise;
}
export function createPrimeMonitor({root=document,origin=location.origin,loadPlayer=loadAPI,windy=null}={}){
  const $=id=>root.getElementById(id);
  const search=$("world-camera-search"),filter=$("world-camera-filter"),catalog=$("world-camera-list");
  const grid=$("world-camera-grid"),images=$("world-camera-images"),summary=$("world-camera-summary"),empty=$("world-camera-empty"),notice=$("world-camera-notice");
  const active=new Map(),snapshots=new Map(),failures=new Map();
  let opened=false,expanded=null;
  const statusNames={playing:"Reproduzindo",ready:"Toque no player para iniciar",paused:"Pausado",buffering:"Carregando",loading:"Conectando"};
  const counts=()=>({playing:[...active.values()].filter(r=>r.status==="playing").length,images:[...snapshots.values()].filter(r=>r.received).length,active:active.size,failed:failures.size});
  function update(){
    const c=counts();
    summary.textContent=c.playing+" em reprodução · "+c.images+" imagens recebidas · "+(c.active-c.playing)+" players aguardando";
    empty.hidden=c.active+c.images>0;
    grid.hidden=!c.active;images.hidden=!c.images;
    $("world-camera-stop").disabled=!opened;
  }
  function unexpand(r){
    if(expanded!==r)return;
    if(document.fullscreenElement===r.card)document.exitFullscreen?.().catch(()=>{});
    r.card.classList.remove("monitor-expanded");expanded=null;
  }
  async function enlarge(r){
    if(expanded===r){unexpand(r);return;}
    if(expanded)unexpand(expanded);
    expanded=r;
    try{if(r.card.requestFullscreen){await r.card.requestFullscreen();return;}}catch{}
    r.card.classList.add("monitor-expanded");
  }
  function remove(r,reason){
    if(!active.has(r.camera.id)||active.get(r.camera.id)!==r)return;
    active.delete(r.camera.id);clearTimeout(r.timeout);unexpand(r);
    try{r.player?.destroy();}catch{}
    r.iframe.removeAttribute("src");r.card.remove();
    if(reason){failures.set(r.camera.id,reason);notice.textContent=r.camera.name+": "+reason+" Retirada do painel.";}
    renderCatalog();update();
  }
  function setStatus(r,next){
    if(active.get(r.camera.id)!==r)return;
    clearTimeout(r.timeout);r.status=next;
    r.card.dataset.status=next;r.label.textContent=statusNames[next]||"Aguardando";
    // No silent "online" badge for a dead or stalled player.
    if(next==="loading"||next==="buffering")r.timeout=setTimeout(()=>remove(r,"O provedor não respondeu a tempo."),30000);
    if(next==="ready")r.timeout=setTimeout(()=>remove(r,"Não houve início de reprodução."),120000);
    update();
  }
  function addVideo(camera){
    if(!opened||active.has(camera.id))return;
    if(active.size>=MAX_MONITOR_PLAYERS){notice.textContent="Limite de doze players simultâneos neste painel. Remova um player para adicionar outro.";return;}
    const url=monitorVideoUrl(camera,origin);if(!url)return;
    failures.delete(camera.id);
    const card=make("article","monitor-card monitor-video"),heading=make("header","monitor-card-head");
    const title=make("strong","",camera.name),label=make("span","monitor-state","Conectando");
    heading.append(title,label);
    const iframe=make("iframe");iframe.title="Player público: "+camera.name;iframe.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";iframe.allowFullscreen=true;iframe.referrerPolicy="strict-origin-when-cross-origin";iframe.src=url;
    const actions=make("footer","monitor-card-actions");
    const r={camera,card,iframe,label,status:"loading",player:null,timeout:null};
    actions.append(link(camera),button("Ampliar",()=>void enlarge(r)),button("Remover",()=>remove(r)));
    card.append(heading,iframe,actions);active.set(camera.id,r);grid.append(card);setStatus(r,"loading");renderCatalog();
    Promise.resolve().then(loadPlayer).then(YT=>{
      if(active.get(camera.id)!==r)return;
      r.player=new YT.Player(iframe,{events:{
        onReady:()=>{if(r.status==="loading")setStatus(r,"ready");},
        onStateChange:event=>{const next=playbackStatus(event.data);if(next==="failed")remove(r,"Transmissão encerrada.");else setStatus(r,next);},
        onError:()=>remove(r,"Reprodução indisponível ou incorporação bloqueada."),
        onAutoplayBlocked:()=>setStatus(r,"ready")
      }});
    }).catch(()=>remove(r,"Não foi possível validar o player."));
  }
  function stopSnapshot(r,reason){
    if(snapshots.get(r.camera.id)!==r)return;
    snapshots.delete(r.camera.id);clearTimeout(r.timer);clearTimeout(r.deadline);if(r.pending){r.pending.onload=null;r.pending.onerror=null;r.pending.removeAttribute("src");}
    unexpand(r);r.card.remove();
    if(reason){failures.set(r.camera.id,reason);notice.textContent=r.camera.name+": "+reason; }
    update();renderCatalog();
  }
  function addSnapshot(camera){
    if(!opened||snapshots.has(camera.id)||!extras.includes(camera)||!camera.image)return;
    failures.delete(camera.id);
    const card=make("article","monitor-card monitor-snapshot"),head=make("header","monitor-card-head");
    const label=make("span","monitor-state","Imagem periódica");head.append(make("strong","",camera.name),label);
    const media=make("div","monitor-image"),actions=make("footer","monitor-card-actions");
    const r={camera,card,received:false,timer:null,deadline:null,pending:null};
    actions.append(link(camera),button("Ampliar",()=>void enlarge(r)),button("Remover",()=>stopSnapshot(r)));
    card.append(head,media,actions);snapshots.set(camera.id,r);
    function refresh(){
      if(!opened||snapshots.get(camera.id)!==r)return;
      const img=make("img");r.pending=img;img.alt="Imagem publicada por "+camera.publisher+" · "+camera.name;img.referrerPolicy="no-referrer";
      const fail=()=>stopSnapshot(r,"Imagem indisponível; fonte retirada.");
      r.deadline=setTimeout(fail,18000);
      img.onerror=fail;
      img.onload=()=>{
        if(snapshots.get(camera.id)!==r)return;
        clearTimeout(r.deadline);r.pending=null;r.received=true;media.replaceChildren(img);
        label.textContent="Recebida "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+" · captura não verificada";
        if(!card.isConnected)images.append(card);
        update();renderCatalog();r.timer=setTimeout(refresh,120000);
      };
      const src=new URL(camera.image);src.searchParams.set("_prime",String(Date.now()));img.src=src.href;
    }
    refresh();update();renderCatalog();
  }
  function renderCatalog(){
    const found=findMonitorSources(search.value);
    const filtered=found.filter(c=>filter.value==="failed"?failures.has(c.id):filter.value==="all"?true:!failures.has(c.id));
    catalog.replaceChildren();
    if(!filtered.length)catalog.append(make("p","world-camera-none","Nenhuma fonte nessa seleção."));
    for(const camera of filtered){
      const row=make("article","monitor-source"),info=make("div","monitor-source-info");
      const failed=failures.get(camera.id);
      info.append(make("strong","",camera.name),make("small","",camera.city+" · "+camera.country+" · "+camera.publisher));
      const url=monitorVideoUrl(camera,origin);
      const available=active.has(camera.id)||snapshots.has(camera.id);
      const desc=available?"Adicionada ao painel":failed?failed:camera.image?"Imagem periódica; disponibilidade não verificada":url?"Player público; disponibilidade não verificada":"Somente no site do provedor";
      info.append(make("small","monitor-source-status",desc));
      const actions=make("div","monitor-source-actions");actions.append(link(camera));
      if(url||camera.image){
        const add=button(available?"Adicionada":failed?"Tentar novamente":"Adicionar",()=>camera.image?addSnapshot(camera):addVideo(camera));add.disabled=available;actions.append(add);
      }
      row.append(info,actions);catalog.append(row);
    }
    $("world-camera-catalog-count").textContent=found.length+" fontes encontradas";
    return found.length;
  }
  function open(query){
    opened=true;
    if(query!==undefined)search.value=query;
    filter.value="available";
    const found=findMonitorSources(search.value);
    // Only freely reusable still images are requested automatically.
    // The received images are labeled as snapshots, never live video.
    for(const c of found)if(c.image&&!failures.has(c.id))addSnapshot(c);
    windy?.open(search.value);
    const n=renderCatalog();update();return n;
  }
  function close(){
    opened=false;windy?.close();for(const r of [...active.values()])remove(r);for(const r of [...snapshots.values()])stopSnapshot(r);update();
  }
  $("world-camera-prepare").addEventListener("click",()=>{
    const candidates=findMonitorSources(search.value).filter(c=>c.embedId&&!failures.has(c.id));
    const preferred=["copacabana","paris-panorama","fuji-city-panorama","usgs-kilauea-video"];
    const ordered=search.value.trim()?candidates:[...preferred.map(id=>candidates.find(c=>c.id===id)).filter(Boolean),...candidates.filter(c=>!preferred.includes(c.id))];
    for(const c of ordered){if(active.size>=MAX_MONITOR_PLAYERS)break;if(!active.has(c.id))addVideo(c);}
    notice.textContent=active.size?"Mosaico iniciado: até "+MAX_MONITOR_PLAYERS+" players públicos incorporáveis. A reprodução começa sem áudio quando o provedor e o navegador permitem; use os controles de cada player para ativar o som.":"Nenhuma fonte de vídeo incorporável nessa seleção.";
  });
  search.addEventListener("input",renderCatalog);
  search.addEventListener("change",()=>{if(opened)windy?.open(search.value);});
  filter.addEventListener("change",renderCatalog);
  $("world-camera-stop").addEventListener("click",()=>{close();opened=true;update();notice.textContent="Monitoramento encerrado.";});
  $("world-camera-retry").addEventListener("click",()=>{failures.clear();notice.textContent="Fontes liberadas para nova tentativa.";open();});
  document.addEventListener("fullscreenchange",()=>{if(expanded&&!document.fullscreenElement&&!expanded.card.classList.contains("monitor-expanded"))expanded=null;});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&expanded)unexpand(expanded);});
  for(const item of WORLD_CAMERAS_CATALOGS){const a=link({sourceUrl:item.all});a.textContent=item.label+" ↗";$("world-camera-directories").append(a);}
  return {open,close,counts,renderCatalog};
}

