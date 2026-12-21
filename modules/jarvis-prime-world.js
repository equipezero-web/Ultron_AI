import {createPrimeMapbox,getPrimeMapboxToken,setPrimeMapboxToken} from "./jarvis-prime-mapbox.js";
import {PUBLIC_WORLD_CAMERAS,findPublicCameras,publicCameraEmbed,cameraDirectorySummary} from "./jarvis-public-world-cameras-model.js";

const GLOBE_LIBRARY="https://cdn.jsdelivr.net/npm/globe.gl@2.45.0/dist/globe.gl.min.js";
const EARTH_TEXTURE="https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg";
const make=(tag,cls,text)=>{
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!==undefined)e.textContent=String(text);
  return e;
};
const $=id=>document.getElementById(id);

export function classifyPrimeWorldIntent(input){
  const q=String(input||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  if(!q||/(?:codigo|program|site|pagina|como criar|como fazer|explique|o que e|como funciona|desenvolv)/.test(q))return null;
  const action=/(?:abre|abrir|abra|mostr|exib|visualiz|quero ver|acess|entr|ver|lig|inici|pesquis|busc|localiz|explor)/.test(q);
  const worldCameras=/(?:cameras?\s+(?:ao vivo\s+)?(?:publicas?|mundiais?|do mundo|de\s+[a-z]+)|webcams?|camera publica|monitoramento visual mundial)/.test(q);
  const globe=/(?:globo(?: terrestre)?|terra 3d|planeta terra|globe 3d|globo 3d)/.test(q);
  if(!action)return null;
  if(worldCameras)return {type:"cameras",search:extractCameraSearch(input)};
  if(globe)return {type:"globe"};
  return null;
}
function extractCameraSearch(input){
  const q=String(input||"");
  const match=q.match(/(?:câmeras?|cameras?|webcams?)\s+(?:ao vivo\s+)?(?:de|do|da|em|no|na)\s+(.+?)(?:[.!?]|$)/i);
  if(!match)return "";
  return match[1].trim().replace(/\s+(?:ao vivo|por favor|agora)$/i,"").slice(0,90);
}
export function createPrimeWorld({onState}={}){
  const panel=$("prime-world"),stage=$("world-globe-stage"),status=$("world-globe-status");
  const results=$("world-camera-list"),search=$("world-camera-search"),player=$("world-camera-player");
  const placeholder=$("world-camera-placeholder"),current=$("world-camera-current");
  let globe=null,loading=null,mode="globe",opened=false,activeCamera=null,resizeObs=null;
  let globeProvider="original";
  const mapbox=createPrimeMapbox({host:$("world-mapbox-stage"),onStatus:message=>{if(globeProvider==="mapbox")status.textContent=message;}});
  const mapboxSetup=$("world-mapbox-setup");
  const changeState=message=>{if(onState)onState(message);};
  function setMode(next){
    mode=next==="cameras"?"cameras":"globe";
    $("world-globe-view").hidden=mode!=="globe";
    $("world-cameras-view").hidden=mode!=="cameras";
    $("world-tab-globe").setAttribute("aria-selected",String(mode==="globe"));
    $("world-tab-cameras").setAttribute("aria-selected",String(mode==="cameras"));
    if(mode==="globe"&&globeProvider==="mapbox")requestAnimationFrame(()=>mapbox.resize());
    else if(mode==="globe"&&globe)requestAnimationFrame(()=>globe.width(Math.max(280,stage.clientWidth)).height(Math.max(260,stage.clientHeight)));
  }
  function close(){
    opened=false;panel.hidden=true;document.body.classList.remove("prime-world-open");
    stopCamera();
    if(globe&&typeof globe.pauseAnimation==="function")globe.pauseAnimation();
    mapbox.close();
  }
  function show(next){
    opened=true;panel.hidden=false;document.body.classList.add("prime-world-open");
    setMode(next);
    if(next==="globe")void showGlobeProvider();
    if(next==="cameras")renderCameras();
  }
  async function showGlobeProvider(){
    const mapboxChosen=globeProvider==="mapbox";
    stage.hidden=mapboxChosen;
    $("world-mapbox-stage").hidden=!mapboxChosen;
    $("world-globe-standard").setAttribute("aria-pressed",String(!mapboxChosen));
    $("world-globe-mapbox").setAttribute("aria-pressed",String(mapboxChosen));
    mapboxSetup.hidden=!mapboxChosen||Boolean(getPrimeMapboxToken());
    if(!opened||mode!=="globe")return;
    if(mapboxChosen){
      if(globe?.pauseAnimation)globe.pauseAnimation();
      if(!getPrimeMapboxToken()){
        status.textContent="Configure o token público Mapbox neste navegador para usar o globo com satélite e ruas.";
        return;
      }
      await mapbox.open();
      requestAnimationFrame(()=>mapbox.resize());
    }else{
      mapbox.close();
      await loadGlobe();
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
      if(!opened||mode!=="globe")return;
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
    activeCamera=null;player.hidden=true;player.removeAttribute("src");
    current.textContent="Nenhuma transmissão selecionada.";
    placeholder.hidden=false;
  }
  function renderCameras(){
    const q=search.value.trim(),found=findPublicCameras({search:q}).slice(0,65);
    const totals=cameraDirectorySummary();
    $("world-camera-summary").textContent=found.length+" resultado(s) exibido(s) · "+totals.indexed+" câmeras públicas catalogadas · sinal ao vivo não verificado.";
    results.replaceChildren();
    if(!found.length){
      results.append(make("p","world-camera-none","Nenhuma câmera cadastrada para essa busca. Consulte os catálogos públicos de origem."));return;
    }
    for(const c of found){
      const row=make("article","world-camera-result");
      const info=make("div","world-camera-info");
      info.append(make("strong","",c.name));
      info.append(make("small","",c.city+" · "+c.country+" · "+c.publisher));
      const actions=make("div","world-camera-actions");
      const link=make("a","","Abrir fonte");link.href=c.sourceUrl;link.target="_blank";link.rel="noopener noreferrer";actions.append(link);
      const embed=publicCameraEmbed(c);
      if(embed){
        const play=make("button","","Reproduzir");play.type="button";
        play.addEventListener("click",()=>playCamera(c,embed));
        actions.prepend(play);
      }
      row.append(info,actions);results.append(row);
    }
  }
  function playCamera(camera,url){
    if(!PUBLIC_WORLD_CAMERAS.some(c=>c.id===camera.id))return;
    stopCamera();
    activeCamera=camera;
    player.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
    player.src=url;
    player.hidden=false;placeholder.hidden=true;
    current.textContent="Reprodução solicitada: "+camera.name+". O sinal ao vivo e a incorporação dependem do provedor externo.";
  }
  $("world-globe-standard").addEventListener("click",()=>{globeProvider="original";void showGlobeProvider();});
  $("world-globe-mapbox").addEventListener("click",()=>{globeProvider="mapbox";void showGlobeProvider();});
  $("world-mapbox-save").addEventListener("click",()=>{
    const input=$("world-mapbox-token");
    const result=setPrimeMapboxToken(input.value);
    input.value="";
    if(!result.ok){status.textContent="Token inválido: utilize somente um token público Mapbox com prefixo pk.*.";return;}
    mapboxSetup.hidden=true;
    void showGlobeProvider();
  });
  $("world-tab-globe").addEventListener("click",()=>show("globe"));
  $("world-tab-cameras").addEventListener("click",()=>show("cameras"));
  $("world-close").addEventListener("click",close);
  $("world-camera-stop").addEventListener("click",stopCamera);
  search.addEventListener("input",renderCameras);
  $("world-globe-reset").addEventListener("click",()=>{
    if(globeProvider==="mapbox")mapbox.reset();
    else if(globe)globe.pointOfView({lat:-8.05,lng:-34.9,altitude:2.6},650);
  });
  function openFromMessage(message){
    const intent=classifyPrimeWorldIntent(message);if(!intent)return false;
    if(intent.type==="cameras"){
      search.value=intent.search;show("cameras");
      changeState("Catálogo de câmeras públicas aberto. Selecione uma fonte; disponibilidade não verificada.");
    }else{
      show("globe");changeState("Abrindo o globo 3D. A renderização depende do navegador e da conexão.");
    }
    return true;
  }
  return {show,close,openFromMessage,get state(){return {opened,mode,globeProvider,globeLoaded:globeProvider==="mapbox"?mapbox.active:Boolean(globe),cameraSelected:activeCamera?.id||null};}};
}
