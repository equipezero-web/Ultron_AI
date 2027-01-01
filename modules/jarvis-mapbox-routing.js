import API_CONFIG from "../config.js";

const normalize=value=>String(value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"")
  .toLowerCase().replace(/\\s+/g," ").trim();
export function parseMapboxRouteIntent(message){
  const raw=String(message||"").trim();
  const text=normalize(raw).replace(/^(?:j\\.?a\\.?r\\.?v\\.?i\\.?s|ultron)[,: ]+/,"").replace(/[.!?]+$/,"").trim();
  const profile=/\\b(?:a pe|caminhando|caminhada)\\b/.test(text)?"walking":\n    /\\b(?:bicicleta|bike|ciclismo)\\b/.test(text)?"cycling":"driving";\n  const routeText=text.replace(/\\s+(?:a pe|caminhando|caminhada|de bicicleta|de bike|ciclismo)$/,"");\n  const match=routeText.match(/^(?:trace|tracar|crie|criar|calcule|calcular|monte|montar|gere|gerar|planeje|planejar)\\s+(?:uma?\\s+)?rota\\s+(?:de|entre)\\s+(.+?)\\s+(?:ate|para|e)\\s+(.+)$/);
  if(!match)return null;
  const origin=match[1].replace(/^(?:o|a)\\s+/,"").trim();
  const destination=match[2].replace(/^(?:o|a)\\s+/,"").trim();
  if(origin.length<2||destination.length<2||origin.length>120||destination.length>120)return null;
  const profile=/\\b(?:a pe|caminhando|caminhada)\\b/.test(text)?"walking":
    /\\b(?:bicicleta|bike|ciclismo)\\b/.test(text)?"cycling":"driving";
  return {origin,destination,profile};
}
function memoryKey(){return window.ULTRON_MEMORY?.getMemoryKey?.()||null;}
export async function createRoute(intent){
  const key=memoryKey();
  if(typeof key!=="string"||key.length<32)throw new Error("Entre na sessão de memória J.A.R.V.I.S. para criar rotas.");
  const base=String(API_CONFIG.backendUrl||"").replace(/\\/+$/,"");
  if(!base)throw new Error("Backend do J.A.R.V.I.S. não configurado.");
  const response=await fetch(base+"/api/mapbox/route",{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({memoryKey:key,...intent})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data?.ok!==true)throw new Error(data?.error||"O Mapbox não conseguiu calcular a rota.");
  return data;
}
function formatDistance(meters){
  return meters>=1000?(meters/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})+" km":Math.round(meters)+" m";
}
function formatDuration(seconds){
  const minutes=Math.max(1,Math.round(seconds/60)),hours=Math.floor(minutes/60),rest=minutes%60;
  return hours?hours+" h "+String(rest).padStart(2,"0")+" min":minutes+" min";
}
export async function runMapboxRoute(message){
  const intent=parseMapboxRouteIntent(message);
  if(!intent)return null;
  const result=await createRoute(intent);
  const route=result.routes[0];
  const summary="ROTA MAPBOX // "+result.places[0].label+" → "+result.places.at(-1).label+
    " · "+formatDistance(route.distanceMeters)+" · "+formatDuration(route.durationSeconds)+
    " · "+intent.profile+". "+(result.routes.length>1?result.routes.length+" alternativas retornadas.":"");
  window.dispatchEvent(new CustomEvent("jarvis:mapbox-route-created",{detail:{...result,selectedRoute:0}}));
  return {ok:true,route:"mapbox-directions",text:summary,data:result};
}
if(typeof window!=="undefined")window.ULTRON_MAPBOX_ROUTING={parse:parseMapboxRouteIntent,run:runMapboxRoute};
