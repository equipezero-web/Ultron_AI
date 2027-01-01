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
function showRoutePanel(result,intent){
  const stage=document.querySelector(".jarvis-cc-center");
  if(!stage)return false;
  stage.querySelector("#jarvis-mapbox-route-panel")?.remove();
  const route=result.routes?.[0],coords=route?.geometry?.coordinates;
  if(!Array.isArray(coords)||coords.length<2)return false;
  const panel=document.createElement("section");panel.id="jarvis-mapbox-route-panel";
  panel.setAttribute("aria-label","Rota calculada pelo Mapbox");
  Object.assign(panel.style,{position:"absolute",zIndex:"40",inset:"12px",padding:"14px",
    border:"1px solid rgba(224,177,92,.55)",borderRadius:"14px",background:"rgba(5,13,24,.96)",
    color:"#f4e7d0",display:"flex",flexDirection:"column",gap:"10px",overflow:"auto",
    boxShadow:"0 16px 48px rgba(0,0,0,.48)"});
  const head=document.createElement("header");Object.assign(head.style,{display:"flex",justifyContent:"space-between",alignItems:"center",gap:"12px"});
  const title=document.createElement("strong");title.textContent="MAPBOX // ROTA CALCULADA";
  const close=document.createElement("button");close.type="button";close.textContent="Fechar";
  Object.assign(close.style,{background:"transparent",color:"#e8c17a",border:"1px solid #8b6a39",borderRadius:"8px",padding:"6px 10px"});
  close.addEventListener("click",()=>panel.remove());head.append(title,close);
  const summary=document.createElement("p");summary.textContent=result.places[0].label+" → "+result.places.at(-1).label;
  summary.style.margin="0";
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 800 320");svg.setAttribute("role","img");
  svg.setAttribute("aria-label","Traçado da rota retornada pelo Mapbox");
  Object.assign(svg.style,{width:"100%",height:"min(42vh,320px)",minHeight:"170px",background:"#071c2c",borderRadius:"10px"});
  const stride=Math.max(1,Math.ceil(coords.length/500));\n  const displayCoords=coords.filter((_,index)=>index%stride===0);\n  if(displayCoords.at(-1)!==coords.at(-1))displayCoords.push(coords.at(-1));\n  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;\n  for(const point of displayCoords){minX=Math.min(minX,point[0]);maxX=Math.max(maxX,point[0]);minY=Math.min(minY,point[1]);maxY=Math.max(maxY,point[1]);}
  const sx=x=>40+(x-minX)/Math.max(1e-9,maxX-minX)*720;
  const sy=y=>280-(y-minY)/Math.max(1e-9,maxY-minY)*240;
  const path=document.createElementNS("http://www.w3.org/2000/svg","path");
  path.setAttribute("d",displayCoords.map((p,i)=>(i?"L":"M")+sx(p[0]).toFixed(2)+","+sy(p[1]).toFixed(2)).join(" "));
  path.setAttribute("fill","none");path.setAttribute("stroke","#e7b85d");path.setAttribute("stroke-width","7");
  path.setAttribute("stroke-linecap","round");path.setAttribute("stroke-linejoin","round");
  const start=document.createElementNS("http://www.w3.org/2000/svg","circle");
  start.setAttribute("cx",sx(coords[0][0]));start.setAttribute("cy",sy(coords[0][1]));start.setAttribute("r","10");start.setAttribute("fill","#6ce0ad");
  const end=document.createElementNS("http://www.w3.org/2000/svg","circle");
  end.setAttribute("cx",sx(coords.at(-1)[0]));end.setAttribute("cy",sy(coords.at(-1)[1]));end.setAttribute("r","10");end.setAttribute("fill","#ff806f");
  svg.append(path,start,end);
  const metrics=document.createElement("p");
  metrics.textContent=formatDistance(route.distanceMeters)+" · "+formatDuration(route.durationSeconds)+
    " · "+intent.profile+" · "+coords.length+" pontos do traçado";
  metrics.style.margin="0";
  const note=document.createElement("small");note.textContent="Traçado e estimativa calculados pelo Mapbox Directions. A visualização do percurso está simplificada; não representa navegação curva a curva.";
  note.style.color="#a8b8c8";
  panel.append(head,summary,svg,metrics,note);stage.append(panel);return true;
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
  showRoutePanel(result,intent);\n  window.dispatchEvent(new CustomEvent("jarvis:mapbox-route-created",{detail:{...result,selectedRoute:0}}));
  return {ok:true,route:"mapbox-directions",text:summary,data:result};
}
if(typeof window!=="undefined")window.ULTRON_MAPBOX_ROUTING={parse:parseMapboxRouteIntent,run:runMapboxRoute};
