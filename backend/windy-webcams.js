import {windyScope,safeWindyUrl} from "../modules/jarvis-windy-scopes.js";
const ENDPOINT="https://api.windy.com/webcams/api/v3/webcams";
export const MAX_CAPTURE_AGE_MS=2*60*60*1000;
const CACHE_MS=4*60*1000;
const PRIME_ORIGIN="https://equipezero-web.github.io";
const inFlight=new Map(), localCache=new Map();
const text=(value,size=150)=>typeof value==="string"?value.trim().slice(0,size):"";
const scenic=new Set(["beach","city","landscape","mountain","meteo","sky","water","lake","nature","park","forest","coast"]);
export function normalizeWindyWebcams(payload,now=Date.now(),scopeId="world"){
  if(!Array.isArray(payload?.webcams))throw Error("INVALID_PROVIDER_RESPONSE");
  const candidates=[],seen=new Set();
  for(const camera of payload.webcams){
    const id=camera?.webcamId,updated=Date.parse(camera?.lastUpdatedOn||"");
    if(!Number.isSafeInteger(id)||id<=0||seen.has(id)||camera.status!=="active"||!Number.isFinite(updated)||updated>now+300000||now-updated>MAX_CAPTURE_AGE_MS)continue;
    // Weather and scenic public views only. Do not include transport/security or indoor feeds.
    const categories=Array.isArray(camera.categories)?camera.categories.map(c=>c?.id):[];
    if(!categories.some(c=>scenic.has(c))||categories.some(c=>["airport","traffic","railway","indoor","security"].includes(c)))continue;
    const name=text(camera.title),link=safeWindyUrl(camera.urls?.detail);
    const image=safeWindyUrl(camera.images?.current?.preview)||safeWindyUrl(camera.images?.current?.icon);
    if(!name||!link||!image)continue;
    const location=camera.location||{};
    candidates.push({id:String(id),name,city:text(location.city,80),country:text(location.country,80),countryCode:text(location.country_code,3),image,sourceUrl:link,
      lastUpdatedOn:new Date(updated).toISOString(),livePlayer:safeWindyUrl(camera.player?.live)});
    seen.add(id);
  }
  // Avoid one country filling the world view when the API returns mixed locations.
  const buckets=new Map();
  for(const c of candidates){const key=c.countryCode||c.country||"unknown";if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(c);}
  const webcams=[];
  while(webcams.length<12&&[...buckets.values()].some(b=>b.length)){
    for(const b of buckets.values()){if(b.length&&webcams.length<12)webcams.push(b.shift());}
  }
  return {ok:true,provider:"Windy",scope:scopeId,webcams,returned:webcams.length,checkedAt:new Date(now).toISOString(),refreshAfterSeconds:240};
}
const result=(code,status,providerStatus)=>({status,body:{ok:false,provider:"Windy",reason:code,...(Number.isInteger(providerStatus)?{providerStatus}:{})}});
export async function fetchWindyScope(env,id,{fetchFn=fetch,now=Date.now()}={}){
  const scope=windyScope(id);
  if(!scope)return result("UNKNOWN_SCOPE",400);
  const key=typeof env?.WINDY_API_KEY==="string"?env.WINDY_API_KEY.trim():"";
  if(!key)return result("KEY_MISSING",503);
  const url=new URL(ENDPOINT);
  for(const [k,v] of Object.entries(scope.params))url.searchParams.set(k,v);
  url.searchParams.set("limit","32");
  url.searchParams.set("include","categories,images,location,player,urls");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
  try{
    // Do not send the key to redirects or user-controlled endpoints.
    const response=await fetchFn(url.href,{method:"GET",headers:{"x-windy-api-key":key,Accept:"application/json"},redirect:"manual",signal:controller.signal});
    if(response.status===401||response.status===403)return result("KEY_REJECTED",503,response.status);
    if(response.status===429)return result("RATE_LIMITED",503,response.status);
    if(response.status>=300&&response.status<400)return result("PROVIDER_REDIRECT",502,response.status);
    if(response.status===400||response.status===422)return result("PROVIDER_QUERY_REJECTED",502,response.status);
    if(!response.ok)return result("PROVIDER_UNAVAILABLE",502,response.status);
    let data;try{data=await response.json();}catch{return result("PROVIDER_SCHEMA_INVALID",502,response.status);}
    if(!Array.isArray(data?.webcams))return result("PROVIDER_SCHEMA_INVALID",502,response.status);
    return {status:200,body:normalizeWindyWebcams(data,now,id)};
  }catch{return result(controller.signal.aborted?"PROVIDER_TIMEOUT":"PROVIDER_NETWORK_ERROR",502);}finally{clearTimeout(timeout);}
}
const headers=(origin,cache=false)=>({
 "Access-Control-Allow-Origin":origin===PRIME_ORIGIN?PRIME_ORIGIN:"https://equipezero-web.github.io",
 "Access-Control-Allow-Methods":"GET, OPTIONS",
 "Access-Control-Allow-Headers":"Content-Type",
 "Vary":"Origin","Content-Type":"application/json; charset=utf-8",
 "X-Content-Type-Options":"nosniff","Cache-Control":cache?"public, max-age=240":"no-store"
});
export async function handleWindyWebcams(request,env,ctx,{fetchFn=fetch,cache=globalThis.caches?.default}={}){
  const origin=request.headers.get("Origin");
  if(origin&&origin!==PRIME_ORIGIN)return new Response(null,{status:403});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
  if(request.method!=="GET")return Response.json({ok:false,reason:"METHOD_NOT_ALLOWED"},{status:405,headers:headers(origin)});
  const incoming=new URL(request.url),id=incoming.searchParams.get("scope")||"world";
  if(!windyScope(id))return Response.json({ok:false,reason:"UNKNOWN_SCOPE"},{status:400,headers:headers(origin)});
  if(typeof env?.WINDY_API_KEY!=="string"||!env.WINDY_API_KEY.trim())return Response.json({ok:false,provider:"Windy",reason:"KEY_MISSING"},{status:503,headers:headers(origin)});
  // A fixed key prevents arbitrary parameters or cache-busting from causing
  // additional upstream calls. Only temporary metadata/URLs, never images.
  const cacheUrl=new URL("/api/world/windy-webcams",incoming.origin);cacheUrl.searchParams.set("scope",id);
  const cacheKey=new Request(cacheUrl.href);
  const now=Date.now();
  const reply=r=>Response.json(r.body,{status:r.status,headers:headers(origin,false)});
  let cached=localCache.get(id);
  if(cached&&cached.expires>now)return reply(cached.value);
  if(cache){try{
    const response=await cache.match(cacheKey);
    if(response){const value=await response.json();const checked=Date.parse(value.checkedAt);
      if(value.ok&&Number.isFinite(checked)&&now-checked<CACHE_MS&&now>=checked)return reply({status:200,body:value});}
  }catch{}}
  let pending=inFlight.get(id);
  if(!pending){
    pending=fetchWindyScope(env,id,{fetchFn,now}).then(r=>{
      localCache.set(id,{expires:Date.now()+(r.status===200?CACHE_MS:30000),value:r});return r;
    }).finally(()=>inFlight.delete(id));
    inFlight.set(id,pending);
  }
  const r=await pending;
  if(cache&&r.status===200){
    const promise=cache.put(cacheKey,Response.json(r.body,{status:200,headers:headers(origin,true)})).catch(()=>{});
    if(ctx?.waitUntil)ctx.waitUntil(promise);else await promise;
  }
  return reply(r);
}
