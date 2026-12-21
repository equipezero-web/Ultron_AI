import {createPrimeMapbox,getPrimeMapboxToken,setPrimeMapboxToken} from "./jarvis-prime-mapbox.js?v=1.5.1";
import {PUBLIC_WORLD_CAMERAS,findPublicCameras,publicCameraEmbed,cameraDirectorySummary,WORLD_CAMERAS_CATALOGS} from "./jarvis-public-world-cameras-model.js?v=1.5.1";

import {classifyPrimeAction} from "./jarvis-prime-actions.js?v=1.5.1";
const GLOBE_LIBRARY="https://cdn.jsdelivr.net/npm/globe.gl@2.45.0/dist/globe.gl.min.js";
const EARTH_TEXTURE="https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg";
const make=(tag,cls,text)=>{
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!==undefined)e.textContent=String(text);
  return e;
};
const $=id=>document.getElementById(id);

export function classifyPrimeWorldIntent(input,context){
  const intent=classifyPrimeAction(input,context);
  return intent&&intent.type!=="gateways"?intent:null;
}
let youtubeApiPromise=null;
function loadYouTubeAPI(){
  if(globalThis.YT?.Player)return Promise.resolve(globalThis.YT);
  if(youtubeApiPromise)return youtubeApiPromise;
  youtubeApiPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");script.src="https://www.youtube.com/iframe_api";script.async=true;
    const timer=setTimeout(()=>{clearInterval(poll);script.remove();reject(Error("YOUTUBE_API_TIMEOUT"));},12000);
    const poll=setInterval(()=>{if(globalThis.YT?.Player){clearInterval(poll);clearTimeout(timer);resolve(globalThis.YT);}},100);
    script.onerror=()=>{clearInterval(poll);clearTimeout(timer);script.remove();reject(Error("YOUTUBE_API_UNAVAILABLE"));};
    document.head.append(script);
  }).catch(error=>{youtubeApiPromise=null;throw error;});
  return youtubeApiPromise;
}
export function createPrimeWorld({onState}={}){
  const panel=$("prime-world"),stage=$("world-globe-stage"),status=$("world-globe-status");
  const results=$("world-camera-list"),search=$("world-camera-search"),player=$("world-camera-player");
  const placeholder=$("world-camera-placeholder"),current=$("world-camera-current");
  let globe=null,loading=null,mode="globe",opened=false,activeCamera=null,resizeObs=null;
  let globeProvider="original",pendingLocation=null,videoPlayer=null,videoGeneration=0,returnFocus=null;
  const observations=new Map();
  const preview=$("world-camera-preview"),source=$("world-camera-source");
  const mapbox=createPrimeMapbox({host:$("world-mapbox-stage"),onStatus:message=>{if(globeProvider==="mapbox")status.textContent=message;}});
  const mapboxSetup=$("world-mapbox-setup");
  const changeState=message=>{if(onState)onState(message);};
  function setMode(next){
    mode=next==="cameras"?"cameras":"globe";
    $("world-globe-view").hidden=mode!=="globe";
    $("world-cameras-view").hidden=mode!=="cameras";
    $("world-tab-globe").setAttribute("aria-selected",String(mode==="globe"));
    $("world-tab-cameras").setAttribute("aria-selected",String(mode==="cameras"));
    if(mode!=="globe"){mapbox.close();globe?.pauseAnimation?.();}
    else stopCamera();
    if(mode==="globe"&&globeProvider==="mapbox")requestAnimationFrame(()=>mapbox.resize());
    else if(mode==="globe"&&globe)requestAnimationFrame(()=>globe.width(Math.max(280,stage.clientWidth)).height(Math.max(260,stage.clientHeight)));
  }
  function close(){
    opened=false;pendingLocation=null;panel.hidden=true;document.body.classList.remove("prime-world-open");
    stopCamera();
    if(globe&&typeof globe.pauseAnimation==="function")globe.pauseAnimation();
    mapbox.close();
  }
  function show(next){
    opened=true;panel.hidden=false;document.body.classList.add("prime-world-open");
    setMode(next);
    if(next==="globe")return showGlobeProvider();
    if(next==="cameras")return renderCameras();
  }
  async function showGlobeProvider(){
    const mapboxChosen=globeProvider==="mapbox";
    stage.hidden=mapboxChosen;
    $("world-mapbox-stage").hidden=!mapboxChosen;
    $("world-globe-standard").setAttribute("aria-pressed",String(!mapboxChosen));
    $("world-globe-mapbox").setAttribute("aria-pressed",String(mapboxChosen));
    mapboxSetup.hidden=!mapboxChosen||Boolean(getPrimeMapboxToken());
    if(!opened||mode!=="globe")return {ok:false,reason:"PANEL_CLOSED"};
    if(mapboxChosen){
      if(globe?.pauseAnimation)globe.pauseAnimation();
      if(!getPrimeMapboxToken()){
        status.textContent="Configure o token público Mapbox neste navegador para usar o globo com satélite e ruas.";
        return {ok:false,reason:"TOKEN_MISSING"};
      }
      const result=await mapbox.open();
      if(!result.ok)mapboxSetup.hidden=false;
      requestAnimationFrame(()=>mapbox.resize());
      return result;
    }else{
      mapbox.close();
      await loadGlobe();
      return {ok:Boolean(globe)};
    }
  }
  function loadLibrary(){
    if(typeof window.Globe==="function")return Promise.resolve();
    if(loading)return loading;
    loading=new Promise((resolve,reject)=>{
      const script=document.createElement("script");script.src=GLOBE_LIBRARY;
      script.async=true;script.crossOrigin="anonymous";
      const timeout=setTimeout(()=>{script.remove();reject(Error("Tempo limite ao carregar visualização 3D."));},14000);
      script.onload=()=>{clearTimeout(timeout);typeof window.Globe==="function"?resolve():reject(Error("Biblioteca 3D indisponível."));};
      script.onerror=()=>{clearTimeout(timeout);reject(Error("Não foi possível carregar a biblioteca de globo."));};
      document.head.append(script);
    }).catch(err=>{loading=null;throw err;});
    return loading;
  }
  function fallbackGlobe(){
    stage.replaceChildren();
    const ball=make("div","prime-world-fallback-globe");ball.setAttribute("role","img");
    ball.setAttribute("aria-label","Representação estática da Terra; renderização 3D indisponível");
    stage.append(ball);
  }
  async function loadGlobe(){
    if(globe){
      requestAnimationFrame(()=>globe.width(Math.max(280,stage.clientWidth)).height(Math.max(260,stage.clientHeight)));
      globe.resumeAnimation?.();status.textContent="Globo 3D carregado · arraste para girar e faça zoom.";return;
    }
    status.textContent="Carregando o globo tridimensional...";
    try{
      await loadLibrary();
      if(!opened||mode!=="globe"||globeProvider!=="original")return;
      stage.replaceChildren();
      const w=Math.max(280,stage.clientWidth),h=Math.max(260,stage.clientHeight);
      const instance=window.Globe()(stage).width(w).height(h)
        .globeImageUrl(EARTH_TEXTURE)
        .backgroundColor("rgba(0,0,0,0)")
        .showAtmosphere(true)
        .atmosphereColor("#61dcae")
        .atmosphereAltitude(0.15);
      const controls=instance.controls?.();
      if(controls){controls.enableDamping=true;controls.autoRotate=true;controls.autoRotateSpeed=0.3;controls.enablePan=false;}
      instance.pointOfView({lat:-8.05,lng:-34.9,altitude:2.6},400);
      globe=instance;
      if(typeof ResizeObserver!=="undefined"){
        resizeObs=new ResizeObserver(()=>{if(opened&&mode==="globe")instance.width(Math.max(280,stage.clientWidth)).height(Math.max(260,stage.clientHeight));});
        resizeObs.observe(stage);
      }
      status.textContent="Globo 3D carregado · arraste para girar e faça zoom.";
    }catch(err){
      fallbackGlobe();
      status.textContent="Globo 3D indisponível neste navegador ou conexão. "+String(err?.message||"")+" O modo estático não oferece navegação.";
    }
  }
  function stopCamera(){
    videoGeneration++;
    if(document.fullscreenElement===preview)document.exitFullscreen?.().catch(()=>{});
    if(videoPlayer){try{videoPlayer.destroy();}catch{}videoPlayer=null;}
    const livePlayer=$("world-camera-player")||player;
    livePlayer.hidden=true;livePlayer.removeAttribute("src");
    // YT.Player.destroy may remove the existing iframe; recreate our fixed slot.
    if(!livePlayer.isConnected){
      livePlayer.id="world-camera-player";preview.append(livePlayer);
    }
    activeCamera=null;preview.hidden=true;preview.classList.remove("expanded");
    current.textContent="Nenhuma transmissão selecionada.";placeholder.hidden=false;
    if(returnFocus?.isConnected&&opened&&mode==="cameras")returnFocus.focus();
    returnFocus=null;
  }
  function renderCameras(){
    const q=search.value.trim(),filter=$("world-camera-filter").value;
    const found=findPublicCameras({search:q}).filter(c=>filter==="all"||observations.get(c.id)===filter);
    const totals=cameraDirectorySummary();
    const observed=[...observations.values()].filter(x=>x==="played").length;
    $("world-camera-summary").textContent=found.length+" câmera(s) · "+totals.embedded+" players incorporáveis · "+observed+" reprodução(ões) observada(s) nesta sessão; sinal ao vivo não confirmado.";
    results.replaceChildren();
    if(!found.length){
      results.append(make("p","world-camera-none","Nenhuma câmera cadastrada para essa busca. Consulte os catálogos públicos abaixo."));return 0;
    }
    for(const c of found){
      const row=make("article","world-camera-result");
      const embed=publicCameraEmbed(c);
      const info=make("div","world-camera-info");
      info.append(make("strong","",c.name));
      info.append(make("small","",c.city+" · "+c.country+" · "+c.publisher));
      const actions=make("div","world-camera-actions");
      const link=make("a","","Fonte oficial ↗");link.href=c.sourceUrl;link.target="_blank";link.rel="noopener noreferrer";actions.append(link);
      if(embed){
        const play=make("button","world-camera-thumb");play.type="button";
        play.setAttribute("aria-label","Ampliar câmera: "+c.name);
        const thumb=make("img");thumb.loading="lazy";thumb.decoding="async";thumb.alt="Miniatura publicada do vídeo";thumb.src="https://i.ytimg.com/vi/"+c.embedId+"/hqdefault.jpg";
        thumb.onerror=()=>{thumb.hidden=true;};
        play.append(thumb,make("span","world-camera-thumb-label","▶ Ampliar"));
        play.addEventListener("click",()=>playCamera(c,embed,play));
        row.append(play);
        const observed=observations.get(c.id);
        info.append(make("small","world-camera-state",observed==="played"?"Reprodução observada nesta sessão":observed==="failed"?"Player indisponível nesta sessão · tente a fonte":"Prévia do provedor · status não verificado"));
      }else{
        const fallback=make("a","world-camera-source-tile","◉ Abrir câmera no provedor ↗");fallback.href=c.sourceUrl;fallback.target="_blank";fallback.rel="noopener noreferrer";
        row.append(fallback);
        info.append(make("small","world-camera-state","Somente no site de origem"));
      }
      row.append(info,actions);results.append(row);
    }
    return found.length;
  }
  function playCamera(camera,url,trigger){
    if(!PUBLIC_WORLD_CAMERAS.some(c=>c.id===camera.id)||publicCameraEmbed(camera)!==url)return;
    stopCamera();
    returnFocus=trigger;activeCamera=camera;
    const generation=++videoGeneration;
    const iframe=$("world-camera-player")||player;
    const target=new URL(url);target.searchParams.set("enablejsapi","1");target.searchParams.set("origin",location.origin);
    iframe.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
    iframe.src=target.href;iframe.hidden=false;placeholder.hidden=true;preview.hidden=false;
    source.href=camera.sourceUrl;current.textContent=camera.name+" · carregando reprodução";
    $("world-camera-stop").focus();
    const update=label=>{if(generation===videoGeneration)current.textContent=camera.name+" · "+label;};
    loadYouTubeAPI().then(YT=>{
      if(generation!==videoGeneration)return;
      videoPlayer=new YT.Player(iframe,{events:{
        onReady:()=>update("player pronto; reprodução ainda não confirmada"),
        onStateChange:event=>{
          const labels={1:"reproduzindo agora (sinal ao vivo não confirmado)",2:"pausado",3:"carregando",0:"reprodução encerrada",5:"pronto para reproduzir"};
          if(generation!==videoGeneration)return;
          if(event.data===1)observations.set(camera.id,"played");
          if(labels[event.data])update(labels[event.data]);
        },
        onError:()=>{if(generation===videoGeneration)observations.set(camera.id,"failed");update("reprodução indisponível; tente a fonte oficial");},
        onAutoplayBlocked:()=>update("toque no player para iniciar")
      }});
    }).catch(()=>update("estado do player não verificado; use os controles ou a fonte oficial"));
  }
  $("world-camera-fullscreen").addEventListener("click",async()=>{
    if(!activeCamera)return;
    try{if(document.fullscreenElement){await document.exitFullscreen();return;}if(preview.requestFullscreen){await preview.requestFullscreen();return;}}catch{}
    preview.classList.toggle("expanded");
  });
  const directories=$("world-camera-directories");
  for(const catalog of WORLD_CAMERAS_CATALOGS){
    const link=make("a","",catalog.label+" ↗");link.href=catalog.all;link.target="_blank";link.rel="noopener noreferrer";directories.append(link);
  }
  $("world-globe-standard").addEventListener("click",()=>{pendingLocation=null;globeProvider="original";void showGlobeProvider();});
  $("world-globe-mapbox").addEventListener("click",()=>{globeProvider="mapbox";void showGlobeProvider();});
  $("world-mapbox-save").addEventListener("click",()=>{
    const input=$("world-mapbox-token");
    const result=setPrimeMapboxToken(input.value);
    input.value="";
    if(!result.ok){status.textContent="Token inválido: utilize somente um token público Mapbox com prefixo pk.*.";return;}
    mapboxSetup.hidden=true;
    const target=pendingLocation;pendingLocation=null;
    if(target)void navigateMapbox(target);
    else void showGlobeProvider();
  });
  $("world-tab-globe").addEventListener("click",()=>show("globe"));
  $("world-tab-cameras").addEventListener("click",()=>show("cameras"));
  $("world-close").addEventListener("click",close);
  $("world-camera-stop").addEventListener("click",()=>{stopCamera();renderCameras();});
  $("world-camera-filter").addEventListener("change",()=>{stopCamera();renderCameras();});
  search.addEventListener("input",()=>{stopCamera();renderCameras();});
  $("world-globe-reset").addEventListener("click",()=>{
    if(globeProvider==="mapbox")mapbox.reset();
    else if(globe)globe.pointOfView({lat:-8.05,lng:-34.9,altitude:2.6},650);
  });
  async function navigateMapbox(intent,signal){
    globeProvider="mapbox";
    const ready=await show("globe");
    if(signal?.aborted||!opened||mode!=="globe"||globeProvider!=="mapbox")return {ok:false,text:"Navegação cancelada."};
    if(!ready?.ok){
      if(ready?.reason==="TOKEN_MISSING"||ready?.reason==="TOKEN_REJECTED"){
        pendingLocation=intent.location?intent:null;
        return {ok:false,text:"O painel satélite Mapbox está aberto, mas precisa de um token público pk.* válido neste navegador. "+(intent.location?"A solicitação para "+intent.location+" será retomada ao configurar o token.":"Configure o token no painel.")};
      }
      return {ok:false,text:"Não consegui inicializar o satélite Mapbox. Verifique a conexão, o token e o suporte a WebGL."};
    }
    if(!intent.location)return {ok:true,text:"Globo Mapbox em modo satélite carregado."};
    const outcome=await mapbox.focus(intent.location,{signal,zoom:intent.zoom});
    if(!outcome.ok){
      if(outcome.reason==="CANCELLED")return {ok:false,text:"Navegação cancelada."};
      status.textContent="Não foi possível localizar "+intent.location+".";
      return {ok:false,text:"Abri o satélite, mas não consegui localizar "+intent.location+". Refine o nome da localidade ou verifique o acesso ao serviço de geocodificação."};
    }
    return {ok:true,text:"Mapa de satélite centralizado em "+outcome.label+"."};
  }
  async function openFromMessage(message,{signal,intent=classifyPrimeWorldIntent(message,{opened,mode,globeProvider})}={}){
    if(!intent)return null;
    if(intent.type==="close-world"){close();return {ok:true,text:"Exploração mundial fechada."};}
    if(intent.type==="cameras"){
      pendingLocation=null;
      stopCamera();search.value=intent.search;$("world-camera-filter").value="all";const count=show("cameras");
      const text=count?"Abri "+count+" câmera(s) públicas"+(intent.search?" para "+intent.search:" do catálogo mundial")+". Selecione uma miniatura para ampliar a transmissão; a disponibilidade é informada pelo player ou pela fonte oficial.":"Não encontrei câmeras no catálogo para "+intent.search+". Abri o painel com links aos diretórios públicos.";
      changeState(text);return {ok:true,text};
    }
    if(intent.type==="globe"){
      pendingLocation=null;
      if(intent.provider==="mapbox")return navigateMapbox(intent,signal);
      const result=await show("globe");
      if(signal?.aborted)return {ok:false,text:"Navegação cancelada."};
      return result?.ok?{ok:true,text:globeProvider==="mapbox"?"Globo Mapbox carregado.":"Globo 3D carregado."}:{ok:false,text:"O painel do globo foi aberto, mas a visualização não foi carregada. Confira a conexão e o suporte a WebGL."};
    }
    return null;
  }
  return {show,close,openFromMessage,get state(){return {opened,mode,globeProvider,globeLoaded:globeProvider==="mapbox"?mapbox.active:Boolean(globe),cameraSelected:activeCamera?.id||null};}};
}
