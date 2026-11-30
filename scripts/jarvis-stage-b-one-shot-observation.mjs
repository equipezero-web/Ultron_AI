// Read-only observation of the one-shot Stage B verification in production.
// This route is the existing public deterministic diagnostic, never active probing.
// Never log credentials, cookies, provider response text or operator messages.
const URL="https://ultron-backend.lucaalves17-20.workers.dev/api/ai";
const question="Diagnóstico dos provedores de IA";
let report=null;
for(let attempt=0;attempt<10;attempt++){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const r=await fetch(URL,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({message:question}),signal:controller.signal,redirect:"error"});
    if(!r.ok)throw Error("diagnostic-http-"+r.status);
    const data=await r.json();
    if(data.model!=="provider-diagnostics")throw Error("wrong-diagnostic-route");
    const check=data.oneShotVerification;
    if(!check||check.campaign!=="stage-b-2026-11-30")throw Error("missing-one-shot-report");
    report=check;
    if(check.ready&&["cloudflare","cohere"].every(name=>
      check.providers?.some(x=>x.provider===name&&x.state!=="pending"&&x.state!=="started")))break;
  }catch(error){
    console.log("One-shot report not yet confirmed: "+String(error?.message||error).slice(0,90));
  }finally{clearTimeout(timer);}
  if(attempt<9)await new Promise(resolve=>setTimeout(resolve,10000));
}
const checks=report?.providers||[];
const safe=Object.fromEntries(["cloudflare","cohere"].map(name=>[
  name,checks.find(x=>x.provider===name)?.state||"not-confirmed"
]));
const summary={campaign:"stage-b-2026-11-30",
  reportReady:report?.ready===true,providers:safe,
  caveat:"Single point-in-time check; not global uptime certification"};
console.log("STAGE B LIVE PROVIDER EVIDENCE "+JSON.stringify(summary));
if(process.env.GITHUB_STEP_SUMMARY){
  const {appendFileSync}=await import("node:fs");
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    "\n### Verificação pontual de provedores — Etapa B\n"+
    "Cloudflare AI: "+safe.cloudflare+"; Cohere: "+safe.cohere+
    "\n\nApenas estados públicos do diagnóstico; sem credenciais, prompts ou respostas do modelo.\n");
}
if(!report?.ready||Object.values(safe).some(x=>x==="not-confirmed"||x==="started"||x==="pending")){
  console.error("One-shot campaign not yet conclusively recorded in D1");
  process.exitCode=1;
}
