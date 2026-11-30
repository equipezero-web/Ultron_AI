// Operator-authorized one-shot verification for Stage B, 2026-11-30.
// Invoked only by the existing Worker cron, not by a public HTTP route.
// D1 INSERT OR IGNORE reserves exactly one attempt per provider across isolates
// and deploys, even when the cron runs every minute. No operator data or secrets.
import {getProviderStatus,probeSingleProvider} from "./providers.js";
import {persistProviderAttempts} from "./provider-diagnostics-db.js";
import {providerDiagnostics} from "./provider-diagnostics.js";

const CAMPAIGN="stage-b-2026-11-30";
const PROVIDERS=["cloudflare","cohere"];
const TABLE=`CREATE TABLE IF NOT EXISTS jarvis_one_shot_provider_verification (
 campaign TEXT NOT NULL,
 provider TEXT NOT NULL,
 state TEXT NOT NULL,
 started_at_ms INTEGER NOT NULL,
 completed_at_ms INTEGER,
 duration_ms INTEGER,
 PRIMARY KEY(campaign,provider)
)`;

function database(env){return typeof env?.ULTRON_DB?.prepare==="function"?env.ULTRON_DB:null;}

async function prepareDatabase(db){
  await db.prepare(TABLE).run();
}

async function reserve(db,provider){
  const result=await db.prepare(`INSERT OR IGNORE INTO jarvis_one_shot_provider_verification
   (campaign,provider,state,started_at_ms) VALUES (?,?,?,?)`)
    .bind(CAMPAIGN,provider,"started",Date.now()).run();
  return result?.meta?.changes===1;
}

async function finish(db,provider,state,durationMs){
  await db.prepare(`UPDATE jarvis_one_shot_provider_verification
    SET state=?,completed_at_ms=?,duration_ms=?
    WHERE campaign=? AND provider=? AND state='started'`)
      .bind(state,Date.now(),durationMs,CAMPAIGN,provider).run();
}

// Never return or persist the upstream error body.
async function checkOne(env,db,provider){
  if(!(await reserve(db,provider)))return;
  const started=Date.now();
  const status=getProviderStatus(env,env.AI)[provider];
  let state="not_configured",attempt=null;
  if(status?.enabled===false)state="disabled";
  else if(status?.configured){
    try {
      await probeSingleProvider(env,provider);
      state="available_observed";
      attempt={provider,status:"success",durationMs:Date.now()-started};
    } catch {
      state="failed_observed";
      attempt={provider,status:"failed",durationMs:Date.now()-started};
    }
  }
  if(attempt){
    providerDiagnostics.record(attempt);
    await persistProviderAttempts(env,[attempt]);
  }
  await finish(db,provider,state,Date.now()-started);
}

// Fail closed without D1. Called once per cron tick, but runs each
// provider only once for this campaign (including across future deployments).
export async function runStageBOneShotVerification(env){
  const db=database(env);
  if(!db)return {ok:false,reason:"d1-unavailable"};
  try{
    await prepareDatabase(db);
    const checks=await Promise.allSettled(PROVIDERS.map(provider=>checkOne(env,db,provider)));
    return {ok:checks.every(x=>x.status==="fulfilled")};
  }catch{
    return {ok:false,reason:"d1-unavailable"};
  }
}

// Aggregate read-only status exposed in the already-public provider diagnostics.
// No prompts, response text, tokens, account identifiers or provider error bodies.
export async function loadStageBOneShotVerification(env){
  const db=database(env);
  if(!db)return {campaign:CAMPAIGN,ready:false,providers:[]};
  try{
    const result=await db.prepare(`SELECT provider,state,completed_at_ms,duration_ms
       FROM jarvis_one_shot_provider_verification WHERE campaign=?`)
      .bind(CAMPAIGN).all();
    const rows=Array.isArray(result?.results)?result.results:[];
    return {campaign:CAMPAIGN,ready:true,providers:PROVIDERS.map(provider=>{
      const row=rows.find(x=>x.provider===provider);
      return {provider,state:row?.state||"pending",
        observedAt:Number.isFinite(Number(row?.completed_at_ms))&&Number(row.completed_at_ms)>0
          ?new Date(Number(row.completed_at_ms)).toISOString():null,
        durationMs:Number.isFinite(Number(row?.duration_ms))&&row?.duration_ms!=null
          ?Number(row.duration_ms):null};
    })};
  }catch{
    return {campaign:CAMPAIGN,ready:false,providers:[]};
  }
}
