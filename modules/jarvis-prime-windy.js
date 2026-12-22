import API_CONFIG from "../config.js";
import {WINDY_SCOPES,scopeFromSearch,windyScope,safeWindyUrl} from "./jarvis-windy-scopes.js?v=1.7.0";
const MAX_AGE=2*60*60*1000,REFRESH_MS=4*60*1000;
const make=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;};
const messages={
 KEY_MISSING:"A chave WINDY_API_KEY não está disponível no Worker.",
 KEY_REJECTED:"A Windy recusou a chave ou as restrições de domínio. Confira a chave e as permissões no painel Windy.",
 RATE_LIMITED:"Limite temporário da Windy. Aguarde alguns minutos.",
 UNKNOWN_SCOPE:"Localidade ainda não disponível no seletor.",
 PROVIDER_UNAVAILABLE:"A Windy não respondeu. Tente novamente mais tarde.",
 PROVIDER_QUERY_REJECTED:"A Windy recusou os parâmetros da consulta.",
 PROVIDER_SCHEMA_INVALID:"A Windy respondeu em formato diferente do esperado.",
 PROVIDER_REDIRECT:"A Windy redirecionou a consulta. O Jarvis não envia a chave a outros endereços.",
 PROVIDER_TIMEOUT:"A Windy não respondeu dentro do prazo.",
 PROVIDER_NETWORK_ERROR:"O Worker não conseguiu estabelecer conexão com a API Windy."
};
export function validateWindyCard(camera,now=Date.now()){
  const time=Date.parse(camera?.lastUpdatedOn||""),image=safeWindyUrl(camera?.image),sourceUrl=safeWindyUrl(camera?.sourceUrl);
  if(!/^\d+$/.test(camera?.id||"")||!camera?.name||!image||!sourceUrl||!Number.isFinite(time)||now-time>MAX_AGE||time>now+300000)return null;
  return {id:camera.id,name:String(camera.name).slice(0,150),city:String(camera.city||"").slice(0,80),country:String(camera.country||"").slice(0,80),image,sourceUrl,lastUpdatedOn:new Date(time).toISOString(),livePlayer:safeWindyUrl(camera.livePlayer)};
}
export function createPrimeWindy({root=document,backend=String(API_CONFIG?.backendUrl||"").replace(/\/$/,""),fetchFn=fetch}={}){
  const $=id=>root.getElementById(id);
  const scope=$("world-windy-scope"),grid=$("world-windy-grid"),status=$("world-windy-status"),refresh=$("world-windy-refresh");
  let opened=false,generation=0,controller=null,timer=null,lastRequest=0;
  let pendingImages=[],receivedCards=[];
  for(const item of WINDY_SCOPES){const option=make("option","",item.label);option.value=item.id;scope.append(option);}
  scope.value="world";
  function clearImages(){
    for(const r of pendingImages){clearTimeout(r.timeout);r.img.onload=null;r.img.onerror=null;r.img.removeAttribute("src");}
    pendingImages=[];receivedCards=[];grid.replaceChildren();grid.hidden=true;
  }
  function cancel(){
    generation++;controller?.abort();controller=null;clearTimeout(timer);timer=null;refresh.disabled=false;clearImages();
  }
  function close(){
    opened=false;cancel();
    status.textContent="Monitoramento Windy encerrado.";
  }
  function schedule(){
    clearTimeout(timer);
    if(opened)timer=setTimeout(()=>{if(document.visibilityState==="hidden")schedule();else void load();},REFRESH_MS);
  }
  function addCard(camera,gen,onFinish){
    const card=make("article","monitor-card windy-card");
    const head=make("header","monitor-card-head");head.append(make("strong","",camera.name),
      make("span","monitor-state",[camera.city,camera.country].filter(Boolean).join(" · ")||"Localidade pública"));
    const anchor=make("a","windy-preview");anchor.href=camera.sourceUrl;anchor.target="_blank";anchor.rel="noopener noreferrer";
    anchor.setAttribute("aria-label","Ver câmera na Windy: "+camera.name);
    const img=make("img");img.alt="Última imagem publicada pela Windy: "+camera.name;img.decoding="async";img.referrerPolicy="strict-origin-when-cross-origin";anchor.append(img);
    const footer=make("footer","monitor-card-head");
    const time=new Date(camera.lastUpdatedOn).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
    footer.append(make("span","monitor-state","Captura informada: "+time+" · imagem, não vídeo"));
    const provider=make("a","monitor-link","Ver na Windy ↗");provider.href=camera.sourceUrl;provider.target="_blank";provider.rel="noopener noreferrer";footer.append(provider);
    if(camera.livePlayer){
      const player=make("a","monitor-link","Player ao vivo informado ↗");player.href=camera.livePlayer;player.target="_blank";player.rel="noopener noreferrer";footer.append(player);
    }
    card.append(head,anchor,footer);
    const record={img,timeout:null};
    const finish=(ok)=>{
      if(gen!==generation||!opened||!pendingImages.includes(record))return;
      clearTimeout(record.timeout);img.onload=null;img.onerror=null;
      pendingImages=pendingImages.filter(r=>r!==record);
      if(ok&&img.naturalWidth>0&&img.naturalHeight>0){
        // Preserve provider image size; no crop/stretch or upscaling.
        receivedCards.push(card);grid.append(card);grid.hidden=false;
      }else img.removeAttribute("src");
      onFinish();
    };
    pendingImages.push(record);
    img.onload=()=>finish(true);img.onerror=()=>finish(false);
    record.timeout=setTimeout(()=>finish(false),15000);
    // Keep signed URLs exactly as returned by Windy. Never add cache-busters.
    img.src=camera.image;
  }
  async function load(){
    if(!opened||!windyScope(scope.value))return;
    cancel();const gen=generation;lastRequest=Date.now();
    const activeScope=scope.value;refresh.disabled=true;
    status.textContent="Consultando câmeras públicas Windy…";
    const localController=new AbortController();controller=localController;
    const timeout=setTimeout(()=>localController.abort(),15000);
    try{
      const url=new URL("/api/world/windy-webcams",backend);url.searchParams.set("scope",activeScope);
      const response=await fetchFn(url.href,{credentials:"omit",signal:localController.signal,cache:"no-store"});
      const data=await response.json().catch(()=>null);
      if(gen!==generation||!opened)return;
      if(!response.ok||!data?.ok||data.provider!=="Windy"){
        status.textContent=(messages[data?.reason]||"Integração Windy indisponível no backend.")+(Number.isInteger(data?.providerStatus)?" (Windy HTTP "+data.providerStatus+")":"");schedule();return;
      }
      const cameras=(Array.isArray(data.webcams)?data.webcams:[]).map(c=>validateWindyCard(c)).filter(Boolean).slice(0,12);
      if(!cameras.length){status.textContent="Nenhuma imagem pública recente encontrada nesta região. Selecione outra região.";schedule();return;}
      let finished=0;
      const onFinish=()=>{
        finished++;
        status.textContent=receivedCards.length+" imagem(ns) recebida(s) · "+(finished< cameras.length?"validando "+(cameras.length-finished)+"…":"atualização automática a cada 4 min.");
        if(finished===cameras.length&&!receivedCards.length)status.textContent="O catálogo respondeu, mas nenhuma imagem carregou. Nenhuma câmera foi marcada disponível.";
      };
      status.textContent="Validando "+cameras.length+" imagens recentes…";
      for(const camera of cameras)addCard(camera,gen,onFinish);
      schedule();
    }catch{
      if(gen===generation&&opened){status.textContent="Não consegui conectar à central Windy. Verifique a conexão e tente novamente.";schedule();}
    }finally{
      clearTimeout(timeout);if(gen===generation){controller=null;refresh.disabled=false;}
    }
  }
  function open(query=""){
    opened=true;
    const requested=scopeFromSearch(query);
    if(requested){scope.value=requested.id;void load();}
    else {cancel();status.textContent="Selecione uma região Windy abaixo para consultar imagens recentes.";}
  }
  refresh.addEventListener("click",()=>{opened=true;void load();});
  scope.addEventListener("change",()=>{opened=true;void load();});
  document.addEventListener("visibilitychange",()=>{if(opened&&document.visibilityState==="visible"&&Date.now()-lastRequest>=REFRESH_MS)void load();});
  return {open,close,load};
}
