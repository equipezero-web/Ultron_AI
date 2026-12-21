/**
 * Shared browser Mapbox configuration with the existing J.A.R.V.I.S. Earth.
 * Mapbox public token (pk.*) is scoped to browser and never committed.
 * Mapbox globe requires WebGL and third-party network connectivity.
 */
const TOKEN_KEY="jarvis_mapbox_pk_v1";
const VERSION="3.30.0";
const TOKEN=/^pk\.[A-Za-z0-9._-]{20,}$/;
export function getPrimeMapboxToken(storage=globalThis.localStorage){
  try{const value=storage?.getItem(TOKEN_KEY)||"";return TOKEN.test(value)?value:"";}catch{return "";}
}
export function setPrimeMapboxToken(input,storage=globalThis.localStorage){
  const token=String(input||"").trim();
  if(!TOKEN.test(token))return {ok:false,reason:"INVALID_PUBLIC_TOKEN"};
  try{storage.setItem(TOKEN_KEY,token);return {ok:true};}
  catch{return {ok:false,reason:"STORAGE_UNAVAILABLE"};}
}
let libraryPromise=null;
function loadPrimeMapbox(){
  if(globalThis.mapboxgl?.Map)return Promise.resolve(globalThis.mapboxgl);
  if(libraryPromise)return libraryPromise;
  libraryPromise=new Promise((resolve,reject)=>{
    if(!document.querySelector('link[data-prime-mapbox]')){
      const css=document.createElement("link");
      css.rel="stylesheet";css.dataset.primeMapbox="true";
      css.href="https://api.mapbox.com/mapbox-gl-js/v"+VERSION+"/mapbox-gl.css";
      document.head.append(css);
    }
    const script=document.createElement("script");
    script.src="https://api.mapbox.com/mapbox-gl-js/v"+VERSION+"/mapbox-gl.js";
    script.async=true;script.crossOrigin="anonymous";
    const deadline=setTimeout(()=>{script.remove();reject(Error("MAPBOX_LOAD_TIMEOUT"));},15000);
    script.onload=()=>{clearTimeout(deadline);globalThis.mapboxgl?.Map?resolve(globalThis.mapboxgl):reject(Error("MAPBOX_UNAVAILABLE"));};
    script.onerror=()=>{clearTimeout(deadline);reject(Error("MAPBOX_NETWORK_FAILURE"));};
    document.head.append(script);
  }).catch(err=>{libraryPromise=null;throw err;});
  return libraryPromise;
}
export function createPrimeMapbox({host,onStatus}){
  let map=null,init=null,ready=false,tokenUsed=null;
  let navigation=0;
  const status=message=>onStatus?.(message);
  const resize=()=>{try{map?.resize();}catch{}};
  async function open(){
    const token=getPrimeMapboxToken();
    if(!token){status("Mapbox precisa de um token público pk.*. Configure-o neste navegador.");return {ok:false,reason:"TOKEN_MISSING"};}
    if(init)return init;
    if(map&&ready&&tokenUsed===token){resize();return {ok:true};}
    if(map){map.remove();map=null;ready=false;}
    init=(async()=>{
      status("Carregando Mapbox GL JS...");
      try{
        const gl=await loadPrimeMapbox();
        if(gl.supported&&!gl.supported())throw Error("WEBGL_UNAVAILABLE");
        gl.accessToken=token;
        host.replaceChildren();
        const instance=new gl.Map({
          container:host,
          style:"mapbox://styles/mapbox/satellite-streets-v12",
          projection:"globe",
          center:[-34.8770,-8.0476],
          zoom:2.2,pitch:0,bearing:0,
          attributionControl:true,antialias:false,
          dragPan:true,scrollZoom:true,doubleClickZoom:true,
          touchZoomRotate:true,maxZoom:20
        });
        map=instance;tokenUsed=token;ready=false;
        instance.touchZoomRotate?.disableRotation?.();
        instance.touchPitch?.disable?.();
        instance.on("style.load",()=>{
          try{instance.setFog({color:"rgba(230,240,246,0.45)","high-color":"rgba(40,98,220,0.55)","space-color":"rgb(9,15,25)","horizon-blend":0.08,"star-intensity":0.65});}catch{}
        });
        
        instance.on("error",event=>{
          const description=String(event?.error?.message||"");
          if(/unauthoriz|forbidden|access token|401|403/i.test(description)){
            status("Mapbox rejeitou o token. Confira as restrições do domínio e a validade no painel Mapbox.");
          }else if(!instance.loaded()){
            status("Não foi possível carregar todos os dados do Mapbox. Verifique a conexão.");
          }
        });
        requestAnimationFrame(resize);
        await new Promise((resolve,reject)=>{
          let done=false;
          const finish=(error)=>{if(done)return;done=true;clearTimeout(timer);instance.off("load",loaded);instance.off("error",failed);error?reject(error):resolve();};
          const loaded=()=>finish();
          const failed=event=>{if(/unauthoriz|forbidden|access token|401|403/i.test(String(event?.error?.message||"")))finish(Error("TOKEN_REJECTED"));};
          const timer=setTimeout(()=>finish(Error("MAPBOX_RENDER_TIMEOUT")),22000);
          instance.on("load",loaded);instance.on("error",failed);
          if(instance.loaded())finish();
        });
        ready=true;status("Mapbox conectado · satélite, ruas e zoom detalhado.");resize();
        return {ok:true};
      }catch(err){
        if(map){try{map.remove();}catch{}map=null;}ready=false;
        status("Mapbox não iniciou: "+String(err?.message||"erro desconhecido")+". O globo alternativo permanece disponível.");
        return {ok:false,reason:String(err?.message||"MAPBOX_ERROR")};
      }finally{init=null;}
    })();
    return init;
  }
  function reset(){
    if(!map)return false;
    map.flyTo({center:[-34.8770,-8.0476],zoom:2.2,pitch:0,bearing:0,duration:1000,essential:true});
    return true;
  }
  async function focus(query,{signal,zoom=false}={}){
    const seq=++navigation;
    const token=getPrimeMapboxToken();
    if(!token)return {ok:false,reason:"TOKEN_MISSING"};
    const initialized=await open();
    if(!initialized.ok)return initialized;
    if(signal?.aborted||seq!==navigation)return {ok:false,reason:"CANCELLED"};
    const term=String(query||"").trim().slice(0,160);
    if(!term)return {ok:true};
    status("Localizando "+term+" no Mapbox...");
    try{
      const search=new URL("https://api.mapbox.com/search/geocode/v6/forward");
      search.search=new URLSearchParams({q:term,access_token:token,language:"pt",limit:"1",autocomplete:"false"});
      const response=await fetch(search,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000),cache:"no-store"});
      if(!response.ok)return {ok:false,reason:"GEOCODE_HTTP_"+response.status};
      const data=await response.json();
      const feature=data.features?.[0],coordinates=feature?.geometry?.coordinates;
      if(!Array.isArray(coordinates)||coordinates.length<2||!coordinates.slice(0,2).every(Number.isFinite))return {ok:false,reason:"LOCATION_NOT_FOUND"};
      if(signal?.aborted||seq!==navigation||!map||!ready)return {ok:false,reason:"CANCELLED"};
      const p=feature.properties||{},bbox=p.bbox||feature.bbox;
      const targetZoom=({country:4,region:6,district:8,place:11,locality:12,neighborhood:14,address:16,street:15}[p.feature_type]||10);
      const label=String(p.full_address||[p.name,p.place_formatted].filter(Boolean).join(", ")||term).slice(0,180);
      map.stop();
      if(Array.isArray(bbox)&&bbox.length===4&&bbox.every(Number.isFinite)&&bbox[0]<bbox[2]&&bbox[1]<bbox[3]){
        map.fitBounds([[bbox[0],bbox[1]],[bbox[2],bbox[3]]],{padding:28,maxZoom:zoom?Math.max(targetZoom,12):targetZoom,duration:0});
      }else map.jumpTo({center:coordinates.slice(0,2),zoom:targetZoom,pitch:0,bearing:0});
      status("Mapbox · "+label);
      return {ok:true,label};
    }catch(error){return {ok:false,reason:signal?.aborted||seq!==navigation?"CANCELLED":"GEOCODE_UNAVAILABLE"};}
  }
  function close(){navigation++;map?.stop?.();}
  return {open,focus,reset,resize,close,get active(){return Boolean(map&&ready);}};
}
