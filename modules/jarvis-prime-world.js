import {createPrimeMapbox,getPrimeMapboxToken,setPrimeMapboxToken} from "./jarvis-prime-mapbox.js?v=1.5.2";
import {createPrimeWindy} from "./jarvis-prime-windy.js?v=1.7.1";
import {scopeFromSearch} from "./jarvis-windy-scopes.js?v=1.7.0";
import {createPrimeMonitor} from "./jarvis-prime-monitor.js?v=1.8.0";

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
export function createPrimeWorld({onState}={}){
  const panel=$("prime-world"),stage=$("world-globe-stage"),status=$("world-globe-status");
  const monitor=createPrimeMonitor({windy:createPrimeWindy()});
  let globe=null,loading=null,mode="globe",opened=false,resizeObs=null;
  let globeProvider="original",pendingLocation=null;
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
    else monitor.close();
    document.body.classList.toggle("prime-monitor-open",mode==="cameras");
    if(mode==="globe"&&globeProvider==="mapbox")requestAnimationFrame(()=>mapbox.resize());
    else if(mode==="globe"&&globe)requestAnimationFrame(()=>globe.width(Math.max(280,stage.clientWidth)).height(Math.max(260,stage.clientHeight)));
  }
  function close(){
    opened=false;pendingLocation=null;panel.hidden=true;document.body.classList.remove("prime-world-open");
    monitor.close();
    document.body.classList.remove("prime-monitor-open");
    if(globe&&typeof globe.pauseAnimation==="function")globe.pauseAnimation();
    mapbox.close();
  }
  function show(next){
    opened=true;panel.hidden=false;document.body.classList.add("prime-world-open");
    setMode(next);
    if(next==="globe")return showGlobeProvider();
    if(next==="cameras")return monitor.open();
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
  async function navigateMapboxRoute(intent,signal){
    globeProvider="mapbox";
    const ready=await show("globe");
    if(signal?.aborted||!opened||mode!=="globe"||globeProvider!=="mapbox")
      return {ok:false,text:"Criação da rota cancelada."};
    if(!ready?.ok)return {ok:false,text:ready.reason==="TOKEN_MISSING"?
      "O Mapbox precisa de um token público pk.* configurado neste navegador.":
      "Não consegui iniciar o Mapbox. Verifique o token, a conexão e o suporte a WebGL."};
    const result=await mapbox.route(intent.origin,intent.destination,{profile:intent.profile,waypoints:intent.waypoints||[],signal});
    if(!result.ok){
      const reason=result.reason==="LOCATION_NOT_FOUND"?"Não encontrei o endereço: "+(result.place||"ponto informado")+". ":
        result.reason==="ROUTE_NOT_FOUND"?"O Mapbox não encontrou um percurso entre esses pontos. ":
        result.reason==="CANCELLED"?"A criação da rota foi cancelada. ":
        /^(?:DIRECTIONS|GEOCODE)_HTTP_(?:401|403)$/.test(result.reason||"")?"O token público Mapbox não tem permissão para Geocoding/Search ou Directions. Confira os escopos do token. ":
        "Não foi possível consultar o Mapbox Directions. ";
      return {ok:false,text:reason+"Confira os locais e tente novamente."};
    }
    const km=(result.distanceMeters/1000).toLocaleString("pt-BR",{maximumFractionDigits:1});
    const mins=Math.max(1,Math.round(result.durationSeconds/60));
    const duration=mins>=60?Math.floor(mins/60)+" h "+(mins%60)+" min":mins+" min";
    const text="Rota criada pelo Mapbox e desenhada no globo satélite: "+result.places[0]+" → "+result.places.at(-1)+
      ". Distância: "+km+" km. Tempo estimado: "+duration+". Perfil: "+result.profile+".";
    changeState(text);return {ok:true,text};
  }
  async function openFromMessage(message,{signal,intent=classifyPrimeWorldIntent(message,{opened,mode,globeProvider})}={}){
    if(!intent)return null;
    if(intent.type==="close-world"){close();return {ok:true,text:"Exploração mundial fechada."};}\n    if(intent.type==="route")return navigateMapboxRoute(intent,signal);
    if(intent.type==="cameras"){
      pendingLocation=null;
      $("world-camera-search").value=intent.search;
      const count=show("cameras");
      const windyScope=scopeFromSearch(intent.search);
      const text="Abri a central mundial"+(intent.search?" para "+intent.search:"")+". "+count+" fontes no catálogo local. "+(windyScope?"Consulta Windy solicitada para "+windyScope.label+"; as imagens aparecem após validação. ":"Selecione uma região Windy para consultar imagens recentes. ")+"Vídeos e imagens têm status separados; nenhuma transmissão é declarada ativa antes de ser observada.";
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
  return {show,close,openFromMessage,get state(){return {opened,mode,globeProvider,globeLoaded:globeProvider==="mapbox"?mapbox.active:Boolean(globe),cameraSelected:null,cameraMonitoring:monitor.counts()};}};
}


