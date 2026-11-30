import assert from "node:assert/strict";
import {runStageBOneShotVerification,loadStageBOneShotVerification} from "../backend/one-shot-provider-verification.js";

function mockDb(){
  const entries=new Map(),attempts=[];
  return {entries,attempts,prepare(sql){
    return {
      args:[],bind(...values){this.args=values;return this;},
      async run(){
        if(sql.includes("INSERT OR IGNORE INTO jarvis_one_shot_provider_verification")){
          const [campaign,provider,state,started]=this.args;
          const key=campaign+"/"+provider;
          if(entries.has(key))return {meta:{changes:0}};
          entries.set(key,{campaign,provider,state,started_at_ms:started});
          return {meta:{changes:1}};
        }
        if(sql.includes("UPDATE jarvis_one_shot_provider_verification")){
          const [state,completed,duration,campaign,provider]=this.args;
          const row=entries.get(campaign+"/"+provider);
          if(row?.state!=="started")return {meta:{changes:0}};
          Object.assign(row,{state,completed_at_ms:completed,duration_ms:duration});
          return {meta:{changes:1}};
        }
        if(sql.includes("INSERT INTO jarvis_provider_attempts")){
          attempts.push(this.args);
        }
        return {meta:{changes:1}};
      },
      async all(){
        if(sql.includes("FROM jarvis_one_shot_provider_verification")){
          return {results:[...entries.values()].filter(x=>x.campaign===this.args[0])};
        }
        return {results:[]};
      }
    };
  }};
}

const db=mockDb();
let cloudflareCalls=0,cohereCalls=0;
const env={
  ULTRON_DB:db,
  COHERE_API_KEY:"test-key",
  AI:{async run(){cloudflareCalls++;return {response:"OK"};}}
};
const prevFetch=globalThis.fetch;
globalThis.fetch=async url=>{
  assert.match(String(url),/api\.cohere\.com\/v2\/chat/);
  cohereCalls++;
  return new Response(JSON.stringify({message:{content:[{text:"OK"}]}}),{status:200});
};
try {
  const [a,b]=await Promise.all([
    runStageBOneShotVerification(env),runStageBOneShotVerification(env)
  ]);
  assert.equal(a.ok&&b.ok,true);
  assert.equal(cloudflareCalls,1,"one Cloudflare inference across concurrent crons");
  assert.equal(cohereCalls,1,"one Cohere inference across concurrent crons");
  await runStageBOneShotVerification(env);
  assert.equal(cloudflareCalls,1,"future cron must not re-bill Cloudflare");
  assert.equal(cohereCalls,1,"future cron must not re-bill Cohere");
  const report=await loadStageBOneShotVerification(env);
  assert.equal(report.ready,true);
  assert.deepEqual(report.providers.map(x=>x.state),["available_observed","available_observed"]);
  assert.equal(db.attempts.length,2);
  assert.doesNotMatch(JSON.stringify(report),/test-key|OK"/);
}finally{globalThis.fetch=prevFetch;}

const secondDb=mockDb();
const missing=await runStageBOneShotVerification({ULTRON_DB:secondDb});
assert.equal(missing.ok,true);
assert.deepEqual((await loadStageBOneShotVerification({ULTRON_DB:secondDb})).providers.map(x=>x.state),
  ["not_configured","not_configured"]);
assert.deepEqual((await loadStageBOneShotVerification({})).providers,[]);
console.log("STAGE B ONE SHOT PASS: two probes exactly once, D1-safe, missing keys, no secrets");
