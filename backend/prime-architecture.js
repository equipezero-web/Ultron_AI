/**
 * J.A.R.V.I.S. Prime architecture contract v1.
 * Executable policy metadata, NOT a claim that every module is implemented.
 * Risk is computed by the application, never granted by the language model.
 */
export const PRIME_NAME="J.A.R.V.I.S. Prime";
export const PRIME_MODULES=Object.freeze([
  {id:"communication",name:"Comunicação",responsibilities:["texto","voz","processamento"],implementation:"partial"},
  {id:"intelligence",name:"Inteligência",responsibilities:["compreensão","raciocínio","planejamento","verificação"],implementation:"partial"},
  {id:"memory",name:"Memória Avançada",responsibilities:["contexto","projetos","retenção","controle"],implementation:"partial"},
  {id:"autonomy",name:"Autonomia e Ferramentas",responsibilities:["planejamento","autorização","execução","auditoria"],implementation:"partial"},
  {id:"experience",name:"Interface e Canvas",responsibilities:["conversa","documentos","código","prévia"],implementation:"partial"},
  {id:"security",name:"Segurança e Integrações",responsibilities:["identidade","permissões","privacidade","integrações"],implementation:"partial"}
]);
export const PRIME_TOOL_CONTRACT=Object.freeze({
  required:["id","operation","risk","resource","permission","executionId"],
  optional:["expiresAt","reversible","estimatedCost","status","evidence"]
});
export const PRIME_TASK_STATES=Object.freeze([
  "received","interpreted","planned","awaiting_approval","authorized",
  "running","verifying","completed","partial","failed","cancelled"
]);
const transitions={
  received:["interpreted","cancelled"],
  interpreted:["planned","failed","cancelled"],
  planned:["authorized","awaiting_approval","cancelled"],
  awaiting_approval:["authorized","cancelled"],
  authorized:["running","cancelled"],
  running:["verifying","partial","failed","cancelled"],
  verifying:["completed","partial","failed"],
  partial:["planned","cancelled"],
  failed:["planned","cancelled"],
  completed:[],cancelled:[]
};
export function nextTaskState(task,next){
  if(!task||!PRIME_TASK_STATES.includes(task.state))return {ok:false,error:"INVALID_TASK"};
  if(!transitions[task.state].includes(next))return {ok:false,error:"INVALID_TRANSITION"};
  return {ok:true,task:{...task,state:next,updatedAt:new Date().toISOString()}};
}
export const PRIME_RISK=Object.freeze({read:0,prepare:1,edit:2,publish:3,critical:4});
export function classifyPrimeOperation(operation){
  const op=String(operation||"").toLowerCase();
  const map={
    "research.search":0,"news.read":0,"weather.read":0,"memory.recall":0,
    "files.read":0,"code.inspect":0,"tests.read":0,
    "document.draft":1,"canvas.edit_local":1,"code.prepare":1,
    "files.edit":2,"repo.edit":2,"tests.run":2,
    "repo.publish":3,"deploy.production":3,"messages.send":3,"device.control":3,
    "data.delete":4,"payment.execute":4,"credentials.rotate":4
  };
  return Object.hasOwn(map,op)?map[op]:4; // default deny: unknown operation is critical
}
const validId=v=>typeof v==="string"&&/^[a-zA-Z0-9._:/-]{1,120}$/.test(v);
export function evaluatePrimePermission(request,grant,clock=Date.now()){
  if(!request||!validId(request.operation)||!validId(request.resource)||!validId(request.actor))
    return {allowed:false,reason:"INVALID_REQUEST"};
  const risk=classifyPrimeOperation(request.operation);
  if(!grant||grant.revoked===true)return {allowed:false,reason:"NO_ACTIVE_GRANT",risk};
  if(!validId(grant.actor)||grant.actor!==request.actor)return {allowed:false,reason:"ACTOR_MISMATCH",risk};
  if(grant.operation!==request.operation)return {allowed:false,reason:"OPERATION_MISMATCH",risk};
  if(grant.resource!==request.resource)return {allowed:false,reason:"RESOURCE_MISMATCH",risk};
  if(!Number.isFinite(grant.expiresAt)||grant.expiresAt<=clock)
    return {allowed:false,reason:"EXPIRED_GRANT",risk};
  if(!Number.isInteger(grant.maxRisk)||grant.maxRisk<risk)
    return {allowed:false,reason:"RISK_NOT_AUTHORIZED",risk};
  if(risk>=3&&(grant.approvedForExecutionId!==request.executionId||!validId(request.executionId)))
    return {allowed:false,reason:"EXPLICIT_APPROVAL_REQUIRED",risk};
  return {allowed:true,reason:"WITHIN_SCOPE",risk};
}
/**
 * The browser is not an authorization boundary. These checks are reusable
 * server-side policy primitives; any future tool endpoint MUST run its own
 * authentication + authorization before action. No execution is performed here.
 */
export function describePrimeArchitecture(){
  return {identity:PRIME_NAME,modules:PRIME_MODULES,
    voiceActive:false,nativeAppAvailable:false,
    externalWriteExecution:"requires_authenticated_server_connector",
    quality:"requires_live_tests_and_grounded_evidence"};
}
