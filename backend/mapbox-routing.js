const MAX_STOPS=12;
const MAX_PLACE_LENGTH=120;
const ALLOWED_PROFILES=new Set(["driving","walking","cycling"]);
const cleanText=value=>String(value??"").replace(/\\s+/g," ").trim().slice(0,MAX_PLACE_LENGTH);
const validCoordinate=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&value[0]>=-180&&value[0]<=180&&value[1]>=-90&&value[1]<=90;

async function geocode(place,token,fetchImpl,signal){
  if(place&&typeof place==="object"&&validCoordinate(place.coordinates)){
    return {coordinates:place.coordinates,label:cleanText(place.label)||place.coordinates.join(", ")};
  }
  const query=cleanText(typeof place==="string"?place:place?.address||place?.label);
  if(!query)throw new Error("Informe um endereço ou coordenada válida para cada ponto.");
  const url=new URL("https://api.mapbox.com/geocoding/v5/mapbox.places/"+encodeURIComponent(query)+".json");
  url.searchParams.set("access_token",token);url.searchParams.set("limit","1");
  url.searchParams.set("autocomplete","false");url.searchParams.set("language","pt");
  const response=await fetchImpl(url,{signal,headers:{Accept:"application/json"}});
  if(!response.ok)throw new Error("Mapbox Geocoding indisponível (HTTP "+response.status+").");
  const data=await response.json();
  const feature=data?.features?.[0];
  if(!validCoordinate(feature?.center))throw new Error("Não foi possível localizar: "+query+".");
  return {coordinates:feature.center,label:cleanText(feature.place_name)||query};
}

export async function createMapboxRoute(env,input={},{
  fetchImpl=fetch,timeoutMs=12000
}={}){
  const token=String(env?.MAPBOX_ACCESS_TOKEN||"").trim();
  if(!token)return {ok:false,configured:false,error:"Mapbox não configurado. Adicione MAPBOX_ACCESS_TOKEN como secret no Worker."};
  const profile=String(input.profile||"driving").toLowerCase();
  if(!ALLOWED_PROFILES.has(profile))return {ok:false,error:"Perfil inválido. Use driving, walking ou cycling."};
  const raw=[input.origin,...(Array.isArray(input.waypoints)?input.waypoints:[]),input.destination];
  if(raw.length<2||raw.length>MAX_STOPS||raw.some(item=>!item))return {ok:false,error:"Informe origem, destino e no máximo "+(MAX_STOPS-2)+" paradas."};
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const places=[];
    for(const place of raw)places.push(await geocode(place,token,fetchImpl,controller.signal));
    const coordinates=places.map(item=>item.coordinates);
    const coordinatePath=coordinates.map(pair=>pair.join(",")).join(";");
    const url=new URL("https://api.mapbox.com/directions/v5/mapbox/"+profile+"/"+coordinatePath);
    url.searchParams.set("access_token",token);url.searchParams.set("overview","full");
    url.searchParams.set("geometries","geojson");url.searchParams.set("steps","true");
    url.searchParams.set("alternatives","true");url.searchParams.set("language","pt");
    const response=await fetchImpl(url,{signal:controller.signal,headers:{Accept:"application/json"}});
    if(!response.ok)return {ok:false,error:"Mapbox Directions indisponível (HTTP "+response.status+")."};
    const data=await response.json();
    const routes=Array.isArray(data?.routes)?data.routes.slice(0,3):[];
    const valid=routes.filter(route=>Array.isArray(route?.geometry?.coordinates)&&route.geometry.coordinates.length>=2&&
      Number.isFinite(route.distance)&&Number.isFinite(route.duration));
    if(!valid.length)return {ok:false,error:"O Mapbox não encontrou um percurso para esses pontos."};
    return {ok:true,provider:"mapbox-directions",profile,places,
      routes:valid.map(route=>({distanceMeters:route.distance,durationSeconds:route.duration,
        geometry:route.geometry,legs:(route.legs||[]).map(leg=>({distanceMeters:leg.distance,durationSeconds:leg.duration,
          summary:cleanText(leg.summary),steps:(leg.steps||[]).slice(0,80).map(step=>({
            instruction:cleanText(step.maneuver?.instruction||step.name||"Continue"),
            distanceMeters:Number.isFinite(step.distance)?step.distance:null,
            durationSeconds:Number.isFinite(step.duration)?step.duration:null
          }))}))})),
      fetchedAt:new Date().toISOString()};
  }catch(error){
    return {ok:false,error:error?.name==="AbortError"?"A consulta ao Mapbox excedeu o tempo limite.":"Falha ao consultar o Mapbox: "+String(error?.message||error).slice(0,160)};
  }finally{clearTimeout(timer);}
}
