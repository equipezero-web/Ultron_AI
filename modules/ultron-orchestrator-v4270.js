import {TASK_CONTEXT} from "./jarvis-task-context.js?v=4.69.0";
import {classifyJarvisTurn,greetingResponse} from "../backend/jarvis-conversation-router.js?v=1.0.0";
import {planAgents} from "../backend/intelligent-task-hub.js";
import {parseVerifiedIntelligenceCommand,runVerifiedIntelligenceCommand} from "./jarvis-verified-intelligence-client.js";
import {parseJarvisEvolutionCommand,showJarvisEvolutionProgress} from "./jarvis-evidence-progress.js?v=5.72.0";
import {parseJarvisOperationalSelfTest,runJarvisOperationalSelfTest} from "./jarvis-operational-selftest.js?v=1.0.2";
import {classifyOperatorTurn,splitOperatorSteps} from "./jarvis-intent-engine.js?v=4.69.0";
import {directPlan,resolveActionPlan,runActionPlan} from "./jarvis-action-engine.js?v=4.104.0";
import {parseLocalCommand,runLocalCommand} from "./jarvis-local-commands.js?v=5.66.0";
import {parseSystemGlobalCommand} from "./jarvis-system-global-command.js";
import {parseDirectorIntent,parseRegionalNewsVisualIntent,parseBriefingIntent,parsePublicCameraAudioIntent,parseCommunicationNotificationIntent,parseNewsVisualCloseIntent,parseMobilePairingIntent} from "./jarvis-communication-intents.js?v=5.55.0";
import {buildRegionalNewsVisual} from "./jarvis-regional-news-visual.js?v=5.54.0";
import {parseMissionControl,assessCompoundMission,createMissionGate} from "./jarvis-mission-safety.js";
import {inspectMissionDependencies,missionStepOutcome,createMissionJournal} from "./jarvis-mission-diagnostics.js";
import {createRecoveryEngine} from "./jarvis-recovery-engine.js";
import {probeRecoveryHealth} from "./jarvis-recovery-probes.js";
import {parseAccountPluginCommand} from "../backend/jarvis-account-plugin-intents.js?v=1.1.0";
import API_CONFIG from "../config.js";
import {showStorageDiagnostic} from "./jarvis-storage-neural.js?v=1.0.1";

const API_BASE = String(API_CONFIG?.backendUrl || "").replace(/\/$/, "");
const output = document.getElementById("output-box");
const input = document.getElementById("command-input");
const sendButton = document.getElementById("btn-send");

const state = {
  ready: true,
  busy: false,
  activeRunId: null,
  lastRunId: null,
  lastRoute: null,
  lastResult: null,
  lastUnifiedState: null,
  processed: 0,
  failed: 0,
  proactiveRecoveries: 0,
  recoveryChecksFailed: 0,
  lastRecovery: null
};

let queue = Promise.resolve();
let queueGeneration = 0;
let activeController = null;
const missionGate = createMissionGate();
const missionJournal = createMissionJournal({maxEntries:12});
function ensureNotStopped(signal) {
  if (signal?.aborted) throw new Error("P0: execução interrompida pelo operador.");
}
let lastVoiceInput={text:"",at:0};
const recoveryEngine=createRecoveryEngine({
  probe:(code,{signal})=>probeRecoveryHealth(code,{baseUrl:API_BASE,signal})
});
const recoveryReportTasks=new Map();

function normalize(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function log(message, alert = false) {
  if (!output) return;
  const line = document.createElement("p");
  if (alert) line.className = "alert";
  const time = new Date().toLocaleTimeString("pt-BR", { hour12: false });
  line.textContent = `> [${time}] [ORCH] ${message}`;
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}

function memoryKey() {
  return window.ULTRON_MEMORY?.getMemoryKey?.() || null;
}

async function post(path, payload = {}, { silent = false } = {}) {
  if (!API_BASE) throw new Error("Backend não configurado.");
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ memoryKey: memoryKey(), ...payload })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ok === false) {
    const error = new Error(data?.error || `HTTP ${response.status}`);
    error.data = data;
    if (!silent) throw error;
    return null;
  }
  return data;
}

function localRunId() {
  return `local-${crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
}

async function beginRun(message) {
  const advisory = planAgents(message);
  if (advisory.steps.length > 1) log(`AGENTES SUGERIDOS // ${advisory.steps.map(step=>step.agent).join(" + ")} // planejamento, sem execução automática.`);
  let telemetry = null;
  try { telemetry = await window.ULTRON_TELEMETRY?.snapshot?.({ event: "orchestrator-start" }); } catch {}
  try {
    const result = await post("/api/orchestrator/start", { message, telemetry: telemetry || {} });
    if (result?.plan?.complex) {
      log(`PLANO ${String(result.plan.intent || "general").toUpperCase()} // ${result.plan.steps?.length || 0} etapas.`);
    }
    return result;
  } catch (error) {
    log(`HISTÓRICO REMOTO // API de execução não acessível (${String(error?.message||"erro de conexão").slice(0,130)}); execução continuará localmente. Isso não confirma falha do D1.`, true);
    return { ok: true, runId: localRunId(), localOnly: true, plan: null };
  }
}

async function recordStep(run, stepKey, module, status, detail = {}) {
  if (!run?.runId || run.localOnly) return;
  try {
    await post("/api/orchestrator/step", {
      runId: run.runId,
      stepKey,
      module,
      status,
      detail
    }, { silent: true });
  } catch {}
}

async function finishRun(run, status, route, result = {}) {
  if (!run?.runId || run.localOnly) return;
  try {
    await post("/api/orchestrator/finish", {
      runId: run.runId,
      status,
      route,
      result: sanitizeResult(result)
    }, { silent: true });
  } catch {}
}

function sanitizeResult(result) {
  if (result == null) return {};
  if (result instanceof Error) return { error: result.message };
  try {
    const clone = JSON.parse(JSON.stringify(result));
    const text = JSON.stringify(clone);
    if (text.length <= 12000) return clone;
    return { summary: text.slice(0, 11000), truncated: true };
  } catch {
    return { value: String(result).slice(0, 2000) };
  }
}

function splitCompound(message) {return splitOperatorSteps(message,6);}

function isAutomationList(text) {
  return /\b(listar|liste|mostrar|mostre)\b.*\bautomac/.test(normalize(text));
}

function isMissionReportIntent(text) {
  const n=normalize(text).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  return /^(?:(?:mostre|mostrar|consulte|consultar|verifique|verificar) )?(?:o )?(?:relatorio|historico|diagnostico|status|estado) (?:das? |de )?missoes(?: recentes| atuais)?$/.test(n) ||
    /^(?:mostre|mostrar|consulte|consultar) (?:a )?(?:ultima|ultima) missao$/.test(n);
}

function isHistoryIntent(text) {
  const n = normalize(text);
  return /\b(historico|atividade|execucoes|ultimos comandos|ultimas execucoes)\b/.test(n) &&
    /\b(ultron|sistema|orquestr|historico|atividade|execucoes)\b/.test(n);
}

function isCameraActivation(text) {
  const n = normalize(text);
  return /\b(camera|sensor|optical|sensor visual)\b/.test(n) &&
    /\b(ativar|ative|ligar|ligue|abrir|abra|mostrar|mostre|conectar|conecte)\b/.test(n);
}

function isCenter3d(text) {
  const n = normalize(text);
  return /\b(centralizar|centralize|resetar|resete|reset)\b/.test(n) &&
    /\b(3d|esfera|neural|holograma|holografica)\b/.test(n);
}

function isStatusIntent(text) {
  const n = normalize(text);
  return /^(status|status do sistema|status do ultron|como esta o sistema|estado do sistema)$/.test(n);
}

async function waitForRuntime(test, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = test();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  return test();
}

async function showHistory() {
  const result = await post("/api/orchestrator/history", { limit: 10 });
  const runs = result?.runs || [];
  if (!runs.length) {
    log("Nenhuma execução registrada ainda.");
    return { ok: true, runs };
  }
  log(`ATIVIDADE RECENTE // ${runs.length} execução(ões):`);
  for (const run of runs) {
    log(`${String(run.status || "-").toUpperCase()} // ${run.route || run.intent || "core"} // ${String(run.message || "").slice(0, 90)}`);
  }
  return { ok: true, runs };
}

async function showMissionReport() {
  const latest=missionJournal.latest();
  if(latest){
    log("MISSÃO // "+latest.id.slice(0,12)+" // "+latest.status.toUpperCase()+
      " // "+latest.steps.filter(s=>s.status==="completed").length+"/"+latest.steps.length+" etapas concluídas.");
    if(latest.preflight){
      log("PRÉ-VERIFICAÇÃO // "+(latest.preflight.ready?"APROVADA":"BLOQUEADA")+" // "+latest.preflight.checks.length+" dependências.");
      latest.preflight.checks.forEach(c=>log(c.label+" // "+c.state.toUpperCase()+" // "+c.code,!c.ready));
    }
    latest.steps.forEach(s=>log("ETAPA "+s.number+" // "+s.status.toUpperCase()+
      (s.route?" // "+s.route:"")+(s.dependsOn?" // depende da "+s.dependsOn:"")));
    if(latest.localOnly)log("Histórico somente nesta página: armazenamento remoto não disponível.",true);
    return {ok:true,run:latest};
  }
  try{
    const result=await post("/api/orchestrator/history",{limit:5},{silent:true});
    const list=result?.runs;
    if(Array.isArray(list)&&list.length){
      log("MISSÕES SALVAS NO BACKEND // "+list.length+" registros:");
      list.forEach(item=>log(String(item.status||"unknown").toUpperCase()+" // "+
        String(item.route||item.intent||"core").slice(0,50)+" // "+String(item.id||"").slice(0,12)));
      // Inspect only a run ID returned by the authenticated, operator-scoped
      // history endpoint. Do not expose original command text or stored payloads.
      let detail=null;
      try { detail=await post("/api/orchestrator/run",{runId:list[0].id},{silent:true}); } catch {}
      const savedSteps=detail?.run?.steps;
      if(Array.isArray(savedSteps)){
        const relevant=savedSteps.filter(step=>/^(?:mission-\d+|preflight|fatal)$/.test(String(step.stepKey||""))).slice(-8);
        relevant.forEach(step=>log(String(step.stepKey||"etapa").slice(0,24).toUpperCase()+
          " // "+String(step.status||"unknown").slice(0,25).toUpperCase()+
          " // "+String(step.module||"core").slice(0,48)));
      }
      return {ok:true,runs:list.map(item=>({id:item.id,status:item.status,route:item.route}))};
    }
  }catch {}
  log("Sem missões recentes verificáveis nesta sessão; backend sem histórico acessível.");
  return {ok:true,runs:[]};
}

// Geographic actions must be executed, not passed to conversational AI.
const geoAliases = /^(?:globo|gllobo|globo terrestre|planeta|planeta terra|terra|mundo|mapa|google earth)$/;
function parseEarthIntent(command) {
  const normalized = normalize(command).replace(/^(?:jarvis|ultron)[, ]+/, '').replace(/^(mostre|mostra|mostrar)-me\s+/, 'me $1 ');
  // A request to show news, pictures or scenes is not a geographic place.
  // Keep media controls out of Earth even when they mention "Neural Ring".
  if(/\b(?:noticias?|manchetes?|imagens?|videos?|cenas?|boletim)\b|diretor visual/.test(normalized))return null;
  if (/^(?:volte?|retorne?|retornar|sair|feche|fechar)\s+(?:ao?|para o)\s+(?:anel|neural ring|ring)(?: neural)?[.!?]*$/.test(normalized))
    return { action: 'ring', place: '' };
  // Natural voice/text orders target the existing Neural Ring instead of opening a second view.
  const scopedPrefix = normalized.match(/^(?:agora )?(?:no|pelo|dentro do) (?:globo|mapa|planeta)(?: 3d| terrestre)?[,:\s]+(?:(?:me )?(?:ache|achar|encontre|encontrar|busque|buscar|procure|procurar|localize|localizar|mostre|mostrar))\s+(.+)$/);
  const scopedSuffix = normalized.match(/^(?:(?:me )?(?:ache|achar|encontre|encontrar|busque|buscar|procure|procurar|localize|localizar|mostre|mostrar))\s+(.+?)\s+(?:no|pelo) (?:globo|mapa|planeta)(?: 3d| terrestre)?[.!?]*$/);
  if (scopedPrefix || scopedSuffix) {
    const place = (scopedPrefix || scopedSuffix)[1].replace(/^(?:o|a|um|uma)\s+/, '').replace(/\s+por favor[.!?]*$/, '').replace(/[.!?]+$/, '').trim();
    return { place };
  }
  // Direct Earth actions must never reach conversational AI or image-search routing.
  if (/^(?:(?:(?:(?:me )?(?:ative|ativar|abra|abrir|inicie|iniciar|habilite|habilitar|ligue|ligar|mostre|mostrar|exiba|exibir)|quero ver|quero abrir|quero ativar)\s+)?(?:o |a )?)?(?:mapa(?: (?:por|de) satelite)?|globo(?: 3d| terrestre)?|google earth|earth explorer|explorador geografico|visao (?:por |de )?satelite)(?: (?:3d|interativo))?[.!?]*$/.test(normalized)) return { place: '' };
  const pattern = /^(?:(?:me )?(?:mostre|mostra|mostrar|abra|abrir|visualize|visualizar|localize|localizar|exiba|exibir|ver)|quero ver|me leve para|ir para)\s+(.+)$/;
  const match = normalized.match(pattern);
  if (!match) return null;
  let target = match[1].replace(/^(?:o|a|um|uma)\s+/, '').trim();
  if (geoAliases.test(target)) return { place: '' };
  target = target.replace(/^(?:mapa|globo|google earth|planeta terra|planeta)\s+(?:de|da|do)\s+/, '');
  target = target.replace(/\s+(?:no|pelo) (?:globo|mapa|planeta)(?: 3d| terrestre)?[.!?]*$/, '');
  target = target.replace(/^(?:a|o|na|no|para|de)\s+/, '').trim();
  if (!target || geoAliases.test(target)) return { place: '' };
  if (/^(?:meu|minha|meus|minhas|produto|produtos|pedido|pedidos|loja|vendas|relatorio|relatorios|mensagens|arquivos|arquivo|foto|fotos|fotografia|fotografias|imagem|imagens|documento|video|camera|sensor|sistema|status|painel|agenda|historico|clima|tempo|previsao|noticia|noticias|resultado|resultados)(?:\b|\s)/.test(target)) return null;
  if (/^(?:camera|sensor|arquivo|foto|imagem|documento|video|sistema|status|painel|agenda|historico|meus dados|suas funcionalidades|suas funcoes|suas capacidades|funcionalidades|habilidades|ferramentas)/.test(target)) return null;
  return { place: target };
}
// Report real Earth module state instead of asking the cloud AI to infer visual status.
function isEarthStatusIntent(command) {
  const normalized = normalize(command).replace(/^(?:jarvis|ultron)[, ]+/, '');
  if (!/\b(globo|mapa|earth|explorador geografico)\b/.test(normalized)) return false;
  if (/\b(ative|ativar|abrir|abra|mostre|mostrar|localize|localizar|visualize|visualizar|inicie|iniciar)\b/.test(normalized)) return false;
  return /\b(integracao|integrado|integrada|conectado|conectada|ativo|ativado|disponivel|pronto|funciona|funcionando|estado|status|carrega|abrindo)\b/.test(normalized) ||
    /\b(nao abre|nao ativa|nao funciona|nao carrega)\b/.test(normalized);
}
function lastAssistantEarthOffer() {
  const lines = Array.from(output?.querySelectorAll('p') || []).reverse();
  const last = lines.find(line => /\[CORE\].*(?:J\.A\.R\.V\.I\.S|ULTRON)/i.test(line.textContent || ''))?.textContent || '';
  if (!last || !/(?:globo|gllobo|mapa|china|brasil|planeta|terra)/i.test(last)) return null;
  if (!/(?:quer|posso|deseja|gostaria|mostrar|mostre|abrir|visualizar)/i.test(last)) return null;
  const named = last.match(/\b(?:china|brasil|recife|jap[aã]o|fran[cç]a|portugal)\b/i);
  return {place: named ? normalize(named[0]) : ''};
}

async function routeSingle(command, run, index = 0, {signal,awaitCompletion=false} = {}) {
  ensureNotStopped(signal);
  const prefix = `step-${index + 1}`;
  const local=await runLocalCommand(command);
  ensureNotStopped(signal);
  if(local){if(!local.quiet)log(local.text,!local.ok);return {route:local.route,ok:local.ok,result:local};}
  const mapboxIntent=window.ULTRON_MAPBOX_ROUTING?.parse?.(command);
  if(mapboxIntent){
    try{
      const result=await window.ULTRON_MAPBOX_ROUTING.run(command);
      log(result.text);
      return {route:result.route,ok:true,result};
    }catch(error){
      const result={ok:false,route:"mapbox-directions",text:"ROTA MAPBOX // "+String(error?.message||error)};
      log(result.text,true);return {route:result.route,ok:false,result};
    }
  }
  const plan=directPlan(command);
  if(plan){const result=await runActionPlan(plan,command,{signal});log(result.text,!result.ok);return {route:result.route,ok:result.ok,result};}
  if (isEarthStatusIntent(command)) {
    const earthState = window.ULTRON_EARTH?.state || null;
    const available = Boolean(earthState?.available);
    const current = available
      ? (earthState.visible ? (earthState.ready ? 'esfera terrestre ativa (' + earthState.mode + ')' : 'esfera terrestre inicializando') : 'módulo instalado; esfera neural ativa')
      : 'módulo indisponível nesta página';
    const text = 'GLOBO // ' + current + '.' + (earthState?.lastError ? ' Último erro: ' + earthState.lastError : '');
    log(text, !available);
    return {route:'earth-status',ok:available,result:{text,...earthState}};
  }
  const deviceCommand=window.ULTRON_DEVICES?.parseDeviceIntent?.(command);
  if(!deviceCommand){const plan=await resolveActionPlan(command);if(plan){const result=await runActionPlan(plan,command,{signal});log(result.text,!result.ok);return {route:result.route,ok:result.ok,result};}}
  const earthIntent = parseEarthIntent(command);
  const isAffirmation = /^(?:sim|quero|pode|claro|isso|isso mesmo|ok|certo|confirmo|com certeza)[.!?\s]*$/.test(normalize(command));
  const place = earthIntent?.place ?? (isAffirmation ? lastAssistantEarthOffer()?.place : null);
  if (place !== null && place !== undefined) {
    const earth = window.ULTRON_EARTH;
    if (earthIntent?.action === 'ring' && earth?.close) {
      earth.close();
      TASK_CONTEXT?.recordAction({action:"earth.close"},{ok:true});
      log('EARTH // Esfera neural restaurada.');
      return { route:'earth-ring', ok:true, result:{text:'Esfera neural restaurada.'} };
    }
    if (earth?.locate) {
      const result = await earth.locate(place);
      const ok = result?.ok === true && Boolean(earth.state?.visible);
      if(ok)TASK_CONTEXT?.recordAction({action:place?"earth.locate":"earth.open",args:{place}},{ok:true});
      log(ok ? 'EARTH // Globo do Neural Ring centralizado' + (place ? ' em ' + place : '') + '.' : 'EARTH // Falha ao localizar: ' + (result?.error || 'indisponível'), !ok);
      return {route:'earth-visual',ok,result:{text:ok ? 'Globo centralizado' + (place ? ' em ' + place : '') + '.' : 'Não foi possível localizar no globo.',place,...result}};
    }
    log('EARTH // Motor terrestre não registrado.',true);
    return {route:'earth-visual',ok:false,result:{text:'Globo não está disponível neste painel.',place}};
  }

  const devices = await waitForRuntime(() => window.ULTRON_DEVICES, 2500);
  const vision = await waitForRuntime(() => window.ULTRON_VISION_ROUTER, 2500);
  const core = await waitForRuntime(() => window.ULTRON_CORE, 3500);

  if (isHistoryIntent(command)) {
    await recordStep(run, prefix, "orchestrator-history", "running", { command });
    const result = await showHistory();
    await recordStep(run, prefix, "orchestrator-history", "completed", { count: result.runs?.length || 0 });
    return { route: "orchestrator-history", ok: true, result };
  }

  const deviceIntent = devices?.parseDeviceIntent?.(command) || null;
  if (deviceIntent || isAutomationList(command)) {
    await recordStep(run, prefix, "device-control", "running", {
      command: deviceIntent?.command || "automations.list",
      deviceType: deviceIntent?.deviceType || null
    });
    const result = await devices.routeNaturalLanguage(command, deviceIntent, {awaitCompletion,signal});
    const waiting = Boolean(result?.needsConfirmation);
    const submitted = Boolean(result?.submitted);
    const ok = result?.ok === true && !submitted;
    await recordStep(
      run,
      prefix,
      "device-control",
      waiting ? "waiting-confirmation" : submitted ? "submitted" : (ok ? "completed" : "failed"),
      { verified: result?.verified === true, status: result?.commandStatus || null }
    );
    return {
      route: "device-control",
      ok,
      waitingConfirmation: waiting,
      submitted,
      result
    };
  }

  if (vision?.isVisualAnalysisCommand?.(command)) {
    await recordStep(run, prefix, "vision", "running", { command });
    const result = await vision.run(command);
    const ok = Boolean(result?.text);
    await recordStep(run, prefix, "vision", ok ? "completed" : "failed", {
      provider: result?.provider || null,
      model: result?.model || null
    });
    return { route: "vision", ok, result };
  }

  if (isCameraActivation(command)) {
    await recordStep(run, prefix, "optical-sensor", "running", { command });
    const result = await core?.activateCamera?.({ openPreview: true, fromOrchestrator: true });
    const active = Boolean(window.ULTRON_MOBILE_CAMERA?.state?.active || window.ULTRON_CAMERA_CONTROLLER?.isActive?.());
    await recordStep(run, prefix, "optical-sensor", active ? "completed" : "failed", { active });
    return { route: "optical-sensor", ok: active, result: result || { active } };
  }

  if (isCenter3d(command)) {
    await recordStep(run, prefix, "neural-3d", "running", { command });
    window.ULTRON_NEURAL_3D?.reset?.();
    await recordStep(run, prefix, "neural-3d", "completed", { centered: true });
    log("NEURAL 3D // esfera centralizada em 0°.");
    return { route: "neural-3d", ok: true, result: { centered: true } };
  }

  if (isStatusIntent(command)) {
    await recordStep(run, prefix, "system-status", "running", { command });
    const result = await core?.status?.();
    await recordStep(run, prefix, "system-status", "completed", result || {});
    return { route: "system-status", ok: true, result };
  }

  await recordStep(run, prefix, "ai-core", "running", { command });
  if (!core?.ask) throw new Error("ULTRON CORE ainda não ficou disponível.");
  const result = await core.ask(command, { fromOrchestrator: true });
  const ok = result?.ok !== false && Boolean(result?.text || result?.provider || result?.success);
  await recordStep(run, prefix, "ai-core", ok ? "completed" : "failed", {
    provider: result?.providerLabel || result?.provider || null,
    smartRouting: result?.smartRouting?.class || null
  });
  return { route: "ai-core", ok, result };
}

function isRingHomeCommand(message) {
  const n=normalize(message).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  return /^(?:voltar|volte|retornar|retorne) (?:ao |para o )?(?:neural|neural ring|anel neural|inicio|inicio do jarvis)(?: jarvis)?$/.test(n) ||
    /^(?:ativar|ative|abrir|abra) (?:o )?(?:neural ring|anel neural)$/.test(n) ||
    /^continuar (?:a )?conversa (?:no|pelo) (?:neural ring|anel neural)$/.test(n);
}

async function executeMessage(message, source = "terminal", approvedMission = false) {
  const clean = String(message || "").trim();
  if (!clean) return null;
  // This guard is inside the execution path as well as at the queue door:
  // a task scheduled before STOP cannot run after STOP, including direct
  // UI/earth commands and previously approved missions.
  if(window.ULTRON_PRIORITY?.state?.frozen)
    return {ok:false,status:"blocked",route:"p0-stop",priority:"P0"};
  const systemGlobal=parseSystemGlobalCommand(clean);
  if(systemGlobal){
    const core=window.ULTRON_CORE;
    let diagnostics=null;
    try{if(typeof core?.status==="function")diagnostics=await core.status();}
    catch(error){log("SISTEMAS // consulta indisponível: "+String(error?.message||error).slice(0,110),true);}
    if(diagnostics){
      const summary=typeof diagnostics==="string"?diagnostics:
        typeof diagnostics?.text==="string"?diagnostics.text:
        "Diagnóstico consultado no núcleo. Detalhes disponíveis no painel SISTEMA.";
      log("SISTEMAS // "+summary.slice(0,500));
    }else log("SISTEMAS // estado não confirmado; diagnóstico indisponível.",true);
    const local=await runLocalCommand("abra a inteligencia global no globo 3d");
    const ok=local?.ok===true;
    log(local?.text||"Inteligência mundial indisponível.",!ok);
    state.processed++;if(!ok)state.failed++;
    state.lastRoute="system-global-composite";
    state.lastResult={route:state.lastRoute,ok,result:{diagnosticsAvailable:Boolean(diagnostics),globeResult:local}};
    return {ok,status:ok?"completed":"failed",results:[state.lastResult]};
  }
  if(parseLocalCommand(clean)?.type==="globe-close"){
    const result=await runLocalCommand(clean);
    if(!result?.quiet)log(result?.text||"Falha ao fechar globo",!result?.ok);
    state.lastRoute="local-globe-close";
    return {ok:result?.ok===true,status:result?.ok?"completed":"failed",results:[
      {route:"local-globe-close",ok:result?.ok===true,result}]};
  }
  if(parseLocalCommand(clean)?.type==="dual-display"){
    const result=await runLocalCommand(clean);
    if(!result?.quiet)log(result?.text||"Modo duas telas indisponível",!result?.ok);
    state.lastRoute="local-dual-display";
    return {ok:result?.ok===true,status:result?.ok?"completed":"failed",
      results:[{route:"local-dual-display",ok:result?.ok===true,result}]};
  }
  // Local navigation never invokes a model, provider, or public web lookup.
  if(isRingHomeCommand(clean)) {
    try {
      // Returning home also dismisses overlapping visual panels and stops
      // remote camera playback; it never accesses device cameras.
      if(window.ULTRON_WORLD_CAMERAS?.state?.open)
        window.ULTRON_WORLD_CAMERAS.hide?.();
      if(window.ULTRON_METEO_CENTER?.state?.visible)
        window.ULTRON_METEO_CENTER.close?.();
      const closed=window.ULTRON_EARTH?.close?.();
      window.JARVIS_COMMAND_CENTER?.setVisualMode?.("ring");
      const ok=Boolean(window.JARVIS_COMMAND_CENTER?.setVisualMode || closed?.ok);
      const message=ok?"NEURAL RING // modo restaurado no painel atual.":
        "NEURAL RING // interface de navegação ainda indisponível.";
      log(message,!ok);
      state.lastRoute="local-neural-ring";
      return {ok,status:ok?"completed":"failed",results:[
        {route:"local-neural-ring",ok,result:{text:message}}]};
    }catch(error) {
      const message="NEURAL RING // Não foi possível restaurar o painel: "+
        String(error?.message||error).slice(0,100);
      log(message,true);
      return {ok:false,status:"failed",results:[{route:"local-neural-ring",ok:false,result:{text:message}}]};
    }
  }
  // Exact meteorology close commands cannot be geocoded or routed to device control.
  if(parseLocalCommand(clean)?.type==="meteorological-close"){
    const result=await runLocalCommand(clean);
    log(result?.text||"Falha ao fechar meteorologia",!result?.ok);
    state.lastRoute="local-meteorological-close";
    return {ok:result?.ok===true,status:result?.ok?"completed":"failed",results:[
      {route:"local-meteorological-close",ok:result?.ok===true,result}]};
  }
  // Clear the visible interface without deleting stored conversations or keys.
  if(parseLocalCommand(clean)?.type==="clear-interface"){
    const result=await runLocalCommand(clean);
    if(!result?.quiet)log(result?.text||"Falha ao limpar o terminal",!result?.ok);
    state.lastRoute="local-clear-interface";
    return {ok:result?.ok===true,status:result?.ok?"completed":"failed",results:[
      {route:"local-clear-interface",ok:result?.ok===true,result}]};
  }

  // Account pairing and legacy memory-key pairing are separate identities.
  // Use the authenticated account's live device registry for read-only Android
  // status instead of assuming a matching device in the memory-key registry.
  const requestedDevice=window.ULTRON_DEVICES?.parseDeviceIntent?.(clean);
  if(requestedDevice?.deviceType==="mobile"&&["device.status","app.list"].includes(requestedDevice.command)){
    try{
      const api=window.JARVIS_ACCOUNT_PLUGINS;
      if(typeof api?.list!=="function")throw Error("Catálogo autenticado de dispositivos indisponível");
      const status=await api.list();
      if(status?.ok!==true||!Array.isArray(status.devices))throw Error("Consulta da conta não confirmada");
      const mobiles=status.devices.filter(d=>d.type==="mobile"&&d.status==="active");
      const online=mobiles.filter(d=>d.online===true);
      if(online.length!==1){
        const message=online.length>1
          ? "BRIDGE ANDROID // Vários celulares estão online nesta conta. Selecione o dispositivo exato no painel de plugins antes de consultar os detalhes."
          : mobiles.length
            ? "BRIDGE ANDROID // Celular pareado, mas sem comunicação recente. Abra o Bridge e toque em INICIAR BRIDGE."
            : "BRIDGE ANDROID // Nenhum celular pareado nesta conta autenticada.";
        log(message,true);
        return {ok:false,status:"failed",results:[{route:"account-device-status",ok:false,result:{text:message}}]};
      }
      if(typeof api.status!=="function"||typeof api.receipt!=="function")
        throw Error("Módulo de status autenticado não carregado");
      const device=online[0];
      const queued=await api.status(device.id,requestedDevice.command);
      if(!queued?.ok||!queued.commandId)throw Error("Servidor recusou consulta do Android");
      let receipt=null;
      for(let attempt=0;attempt<8;attempt++){
        await new Promise(resolve=>setTimeout(resolve,1000));
        receipt=await api.receipt(queued.commandId);
        if(["completed","failed","expired","cancelled"].includes(receipt?.command?.status))break;
      }
      const resultStatus=receipt?.command?.status||"pending";
      const actual=receipt?.command?.result||{};
      const listing=requestedDevice.command==="app.list";
      const verified=resultStatus==="completed"&&(listing
        ? actual.ok===true&&Array.isArray(actual.apps)&&actual.scope==="approved-launcher-apps-only"
        : actual.bridge==="online"&&typeof actual.model==="string"&&actual.model.length>0);
      const message=verified&&listing
        ? "APLICATIVOS AUTORIZADOS NO ANDROID // "+
          (actual.apps.length?actual.apps.slice(0,30).map(app=>String(app.label||"Aplicativo").slice(0,60)).join("; "):"nenhum. Autorize aplicativos na lista do Bridge.")+
          ". Esta é a lista aprovada no aparelho, não uma lista inventada."
        :verified
        ? "BRIDGE ANDROID CONFIRMADO // "+String(actual.manufacturer||"Android").slice(0,40)+
          " "+String(actual.model).slice(0,65)+
          " // Android "+String(actual.androidRelease||"não informado").slice(0,24)+
          " // SDK "+String(actual.sdk||"não informado").slice(0,8)+
          ". Confirmação recebida diretamente do aplicativo pareado."
        : "BRIDGE ANDROID // "+
          (resultStatus==="pending"||resultStatus==="claimed"
            ? "Consulta enviada, mas o celular ainda não confirmou o comando."
            : "Consulta não confirmada pelo celular: "+String(actual.error||resultStatus).slice(0,90));
      log(message,!verified);
      state.lastRoute="account-device-status";
      return {ok:verified,status:verified?"completed":
        resultStatus==="pending"||resultStatus==="claimed"?"submitted":"failed",results:[
        {route:"account-device-status",ok:verified,result:{text:message,commandStatus:resultStatus,
          verified,commandId:queued.commandId}}]};
    }catch(error){
      const message="BRIDGE ANDROID // Falha na consulta autenticada: "+
        String(error?.message||error).slice(0,150)+
        ". Confira o login da conta; não foi realizada pesquisa na web.";
      log(message,true);
      return {ok:false,status:"failed",results:[{route:"account-device-status",ok:false,result:{text:message}}]};
    }
  }
  // Explicit account-plugin actions take precedence over EARTH place detection and TV routing.
  // Report device execution only after an authenticated receipt confirms completion.
  const accountIntent=parseAccountPluginCommand(clean);
  // Account-scoped plugin lists must use the authenticated catalog, not generic AI/web search.
  if(accountIntent?.kind==="list") {
    try {
      const api=window.JARVIS_ACCOUNT_PLUGINS;
      if(typeof api?.list!=="function")throw Error("Catálogo de plugins indisponível");
      const status=await api.list();
      if(status?.ok!==true||!Array.isArray(status.plugins))throw Error("Catálogo não confirmado pela conta");
      const detail=status.plugins.map(p=>String(p.name||p.id).slice(0,50)+
        ": "+(p.installed?"INSTALADO":"não instalado")).join("; ");
      const message="PLUGINS DA CONTA // "+(detail||"nenhum plugin disponível")+
        ". Esta lista é do servidor autenticado, não de uma pesquisa pública.";
      log(message);
      state.lastRoute="account-plugin-list";
      return {ok:true,status:"completed",results:[{route:"account-plugin-list",ok:true,result:{text:message}}]};
    }catch(error) {
      const message="Não foi possível consultar os plugins reais: "+String(error?.message||error).slice(0,160)+
        ". Confira o login Cloudflare Access; nenhuma lista foi presumida.";
      log(message,true);
      return {ok:false,status:"failed",results:[{route:"account-plugin-list",ok:false,result:{text:message}}]};
    }
  }
  if(accountIntent?.kind==="execute") {
    const api=window.JARVIS_ACCOUNT_PLUGINS;
    try {
      if(typeof api?.list!=="function"||typeof api?.execute!=="function")
        throw Error("Módulo de plugins da conta indisponível");
      const status=await api.list();
      const plugin=status?.plugins?.find(p=>p.id===accountIntent.pluginId);
      if(!plugin?.installed)throw Error("Plugin "+accountIntent.pluginId+" não instalado");
      const candidates=(status.devices||[]).filter(d=>
        d.online && d.type===(accountIntent.preferredType||"mobile") &&
        (accountIntent.actionId==="youtube.open"
          ? (d.capabilities?.includes("youtube.open")||d.capabilities?.includes("app.open"))
          : d.capabilities?.includes(accountIntent.actionId)));
      if(candidates.length!==1)
        throw Error(candidates.length?"Mais de um dispositivo compatível; selecione um dispositivo":"Nenhum dispositivo compatível online");
      const target=candidates[0];
      const queued=await api.execute({pluginId:accountIntent.pluginId,
        actionId:accountIntent.actionId,deviceId:target.id,
        payload:accountIntent.payload||{}});
      if(!queued?.ok||!queued?.commandId)throw Error("Comando não aceito pela conta");
      const isStorage=accountIntent.actionId==="storage.diagnostics";
      if(isStorage)showStorageDiagnostic({deviceName:target.name,status:"pending"});
      let receipt=null;
      if(typeof api.receipt==="function"){
        for(let attempt=0;attempt<5;attempt++){
          await new Promise(resolve=>setTimeout(resolve,1000));
          receipt=await api.receipt(queued.commandId);
          if(["completed","failed","cancelled","expired"].includes(receipt?.command?.status))break;
        }
      }
      const resultStatus=receipt?.command?.status||"pending";
      const delivered=receipt?.command?.result||{};
      const success=resultStatus==="completed" && delivered?.requiresUserTap!==true;
      if(isStorage){
        const diagnostic=receipt?.command?.result||{};
        const rendered=showStorageDiagnostic({deviceName:target.name,status:resultStatus,result:diagnostic});
        if(success&&!rendered){
          const warning="Bridge concluiu o comando, mas não retornou medidas válidas de armazenamento.";
          log(warning,true);
          return {ok:false,status:"failed",results:[{route:"account-plugin-execute",ok:false,result:{text:warning}}]};
        }
      }
      const message=delivered?.requiresUserTap===true
        ?"Comando entregue ao Android, mas o Android 15 exige tocar na notificação para abrir o aplicativo. A abertura automática em segundo plano não foi confirmada."
        :success
        ?(isStorage?"Diagnóstico do armazenamento exibido no Neural Ring para "+target.name+".":"Plugin "+accountIntent.actionId+" confirmado pelo celular "+target.name+".")
        :resultStatus==="pending"||resultStatus==="claimed"
          ?"Comando "+accountIntent.actionId+" enviado ao celular "+target.name+
            "; aguardando confirmação do Android. Confira a notificação no aparelho."
          :"Falha ao executar "+accountIntent.actionId+" no celular "+target.name+
            ": "+String(receipt?.command?.result?.error||resultStatus);
      log(message,!success&&resultStatus!=="pending"&&resultStatus!=="claimed");
      state.lastRoute="account-plugin-execute";
      return {ok:success,status:success?"completed":
        resultStatus==="pending"||resultStatus==="claimed"?"submitted":"failed",
        results:[{route:"account-plugin-execute",ok:success,result:{text:message,
          commandId:queued.commandId,commandStatus:resultStatus}}]};
    }catch(error){
      const message="Comando do plugin não executado: "+String(error?.message||error);
      if(accountIntent.actionId==="storage.diagnostics")showStorageDiagnostic({status:"failed",message});
      log(message,true);
      return {ok:false,status:"failed",results:[{route:"account-plugin-execute",
        ok:false,result:{text:message}}]};
    }
  }
  // Account-scoped Android pairing must not fall through to the LG webOS device router.
  // The authenticated account API generates the code; this is not a TV pairing code.
  if (parseAccountPluginCommand(clean)?.kind === "pair") {
    try {
      const api=window.JARVIS_ACCOUNT_PLUGINS;
      if(typeof api?.pair!=="function")throw Error("Módulo de conta indisponível");
      const response=await api.pair();
      if(!response?.ok||!response?.code)throw Error("Código não confirmado pela API");
      const message="Código de pareamento Android: "+response.code+
        ". Válido por "+Math.round((response.expiresInSeconds||600)/60)+
        " minutos. Abra o Ultron Bridge no celular e informe esse código. Não compartilhe o código.";
      log(message);
      state.lastRoute="account-android-pair";
      return {ok:true,status:"completed",results:[{route:"account-android-pair",ok:true,result:{text:message}}]};
    } catch(error) {
      const message="Pareamento Android não iniciado: "+String(error?.message||"falha de autenticação")+
        ". Confira a sessão Cloudflare Access e tente novamente.";
      log(message,true);
      return {ok:false,status:"failed",results:[{route:"account-android-pair",ok:false,result:{text:message}}]};
    }
  }
  const controller = new AbortController();
  activeController = controller;
  const signal = controller.signal;
  try {
    const previewParts = splitCompound(clean);
    const mission = assessCompoundMission(previewParts, window.ULTRON_DEVICES?.parseDeviceIntent);
    if (mission.blocked) {
      log("MISSÃO BLOQUEADA // ações destrutivas, financeiras, comunicações externas ou acesso a segredos exigem fluxos separados.",true);
      return {ok:false,status:"blocked",results:[]};
    }
    if (mission.requiresApproval && !approvedMission) {
      const preview = missionGate.preview(clean, previewParts);
      log("MISSÃO PENDENTE " + preview.code + " // " + preview.parts.length + " etapas com efeitos em dispositivos.");
      preview.parts.forEach((part,i)=>log("PRÉVIA " + (i+1) + "/" + preview.parts.length + " // " + part));
      log('Nenhum comando foi enviado. Para autorizar: "confirmar missão ' + preview.code + '". Para descartar: "cancelar missão ' + preview.code + '". Válido por 2 minutos.');
      return {ok:false,status:"waiting-confirmation",code:preview.code,results:[]};
    }


  // Explicit worldwide intelligence commands must reach the real D1/map module
  // BEFORE generic autonomy or atmospheric mapping plans consume "monitoramento mundial".
  if(parseLocalCommand(clean)?.type==="global-intelligence"){
    const local=await runLocalCommand(clean);
    if(signal.aborted)return {ok:false,status:"cancelled",results:[]};
    state.processed++;if(!local.ok)state.failed++;
    state.lastRoute=local.route;state.lastResult={route:local.route,ok:local.ok,result:local};
    if(!local.quiet)log(local.text,!local.ok);
    return {ok:local.ok,status:local.ok?"completed":"failed",results:[state.lastResult]};
  }
  const singlePlan=splitCompound(clean).length===1?directPlan(clean):null;
  if(singlePlan){
    const result=await runActionPlan(singlePlan,clean,{signal});state.processed++;if(!result.ok&&!result.cancelled)state.failed++;state.lastRoute=result.route;state.lastResult={route:result.route,ok:result.ok,result};log(result.text,!result.ok);return {ok:result.ok,status:result.status,results:[state.lastResult]};
  }
  if(parseLocalCommand(clean)){
    const local=await runLocalCommand(clean);
    if(signal.aborted)return {ok:false,status:"cancelled",results:[]};
    state.processed++;if(!local.ok)state.failed++;
    state.lastRoute=local.route;state.lastResult={route:local.route,ok:local.ok,result:local};
    if(!local.quiet)log(local.text,!local.ok);
    return {ok:local.ok,status:local.ok?"completed":"failed",results:[state.lastResult]};
  }
  state.busy = true;
  document.getElementById("system-mode")?.replaceChildren(document.createTextNode("ORCHESTRATING"));
  log(`INPUT ${source.toUpperCase()} // ${clean}`);
  const run = await beginRun(clean);
  if (signal.aborted) {
    await finishRun(run, "cancelled", "p0-stop", { source });
    log("P0 // execução interrompida antes das etapas.");
    state.busy = false;
    const mode=document.getElementById("system-mode");
    if(mode && mode.textContent==="ORCHESTRATING") mode.textContent="STANDBY";
    return {ok:false,status:"cancelled",runId:run.runId,results:[]};
  }
  state.activeRunId = run.runId;
  state.lastRunId = run.runId;

  const parts = splitCompound(clean);
  missionJournal.create({id:run.runId,total:parts.length,source,localOnly:Boolean(run.localOnly)});
  const intent=classifyOperatorTurn(clean);
  if(intent.compound)log("INTENÇÃO // "+intent.kind.toUpperCase()+" // "+parts.length+" etapas.");
  if (parts.length > 1) log(`COMANDO COMPOSTO // ${parts.length} etapas em sequência.`);

  const results = [];
  let finalRoute = null;
  let finalStatus = "completed";

  try {
    if(parts.length>1){
      const preflight=await inspectMissionDependencies(parts,{
        parseDeviceIntent:part=>window.ULTRON_DEVICES?.parseDeviceIntent?.(part)||null,
        listDevices:()=>{
          if(!memoryKey())throw new Error("Identidade do operador não carregada.");
          if(typeof window.ULTRON_DEVICES?.listDevices!=="function")throw new Error("Gateway de dispositivos não inicializado.");
          return window.ULTRON_DEVICES.listDevices();
        },
        isCameraActivation,
        cameraAvailable:()=>typeof window.ULTRON_CORE?.activateCamera==="function"
      });
      missionJournal.preflight(run.runId,preflight);
      if(signal.aborted) {
        finalStatus="cancelled";
      }else{
        await recordStep(run,"preflight","mission-dependencies",preflight.ready?"completed":"failed",{
          verified:true,checks:preflight.checks.map(c=>({key:c.key,code:c.code,ready:c.ready,state:c.state}))
        });
        for(const check of preflight.checks)log("DEPENDÊNCIA // "+check.label+" // "+
          check.state.toUpperCase()+" // "+check.detail,!check.ready);
        if(!preflight.ready){
          state.failed+=1;
          state.lastRoute="mission-dependencies";
          state.lastResult={route:"mission-dependencies",ok:false,blocking:preflight.blocking};
          missionJournal.finish(run.runId,"failed");
          await finishRun(run,"failed","mission-dependencies",{
            code:"MISSION_PREFLIGHT_BLOCKED",blocking:preflight.blocking,executedSteps:0
          });
          log("MISSÃO BLOQUEADA ANTES DA EXECUÇÃO // "+preflight.blocking.join(", "),true);
          return {ok:false,status:"failed",runId:run.runId,blocking:preflight.blocking,results:[]};
        }
      }
    }
    for (let i = 0; i < parts.length && finalStatus==="completed"; i += 1) {
      if(signal.aborted){finalStatus="cancelled";break;}
      if(!missionJournal.beginStep(run.runId,i)){
        finalStatus="failed";
        log("DEPENDÊNCIA DA ETAPA "+(i+1)+" NÃO CONCLUÍDA. Sequência interrompida.",true);
        break;
      }
      const part=parts[i];
      if(parts.length>1)log(`ETAPA ${i+1}/${parts.length} // ${part}`);
      const routed=await routeSingle(part,run,i,{signal,awaitCompletion:parts.length>1});
      const outcome=missionStepOutcome(routed,signal.aborted);
      missionJournal.finishStep(run.runId,i,outcome,routed?.route);
      results.push(routed);
      finalRoute=finalRoute||routed?.route;
      await recordStep(run,"mission-"+(i+1),routed?.route||"unknown",outcome,{
        verified:outcome==="completed" && routed?.result?.verified!==false,
        outcome,
        stepIndex:i+1,
        dependsOn:i===0?null:i
      });
      if(outcome!=="completed") finalStatus=outcome;
    }

    if(signal.aborted)finalStatus="cancelled";
    missionJournal.finish(run.runId,finalStatus);
    state.processed += 1;
    if (finalStatus === "failed") state.failed += 1;
    state.lastRoute = finalRoute;
    state.lastResult = results.at(-1) || null;
    await finishRun(run, finalStatus, parts.length > 1 ? "multi-step" : finalRoute, {
      source,
      stepCount: results.length,
      routes: results.map((item) => item.route),
      results: missionJournal.get(run.runId)?.steps.map(item=>({
        step:item.number,route:item.route,status:item.status,dependsOn:item.dependsOn
      })) || []
    });
    await window.ULTRON_TELEMETRY?.push?.({
      event: "orchestration-complete",
      orchestration: {
        runId: run.runId,
        status: finalStatus,
        route: parts.length > 1 ? "multi-step" : finalRoute,
        steps: results.length
      }
    });
    log(`FINAL // ${finalStatus.toUpperCase()} // ${parts.length > 1 ? "MULTI-STEP" : (finalRoute || "CORE")}.`, finalStatus === "failed");
    return { ok: finalStatus === "completed", status: finalStatus, runId: run.runId, results };
  } catch (error) {
    const currentMission=missionJournal.get(run.runId);
    const activeIndex=currentMission?.steps.findIndex(item=>item.status==="running")??-1;
    if(activeIndex>=0)missionJournal.finishStep(run.runId,activeIndex,signal.aborted?"cancelled":"failed",finalRoute||"orchestrator");
    if (signal.aborted) {
      missionJournal.finish(run.runId,"cancelled");
      await finishRun(run, "cancelled", "p0-stop", { source, completedSteps: results.length });
      log("P0 // interrompido; nenhuma nova etapa será iniciada.");
      return {ok:false,status:"cancelled",runId:run.runId,results};
    }
    state.failed += 1;
    missionJournal.finish(run.runId,"failed");
    state.lastResult = { error: error.message };
    await recordStep(run, "fatal", finalRoute || "orchestrator", "failed", { error: error.message });
    await finishRun(run, "failed", finalRoute || "orchestrator", { error: error.message });
    log(`FALHA // ${error.message}`, true);
    return { ok: false, status: "failed", runId: run.runId, error };
  } finally {
    state.busy = false;
    state.activeRunId = null;
    const mode = document.getElementById("system-mode");
    if (mode && mode.textContent === "ORCHESTRATING") mode.textContent = "STANDBY";
    state.activeRunId = null;
  }
  } finally {
    if (activeController === controller) activeController = null;
  }
}

// The priority-core v4.30 gate can intercept P0 before enqueue() runs.
// Listen for its actual emergency event to cancel mission, device and visual
// work, rather than relying only on the local terminal/voice P0 parser.
let lastPriorityStopEpoch=-1;
function cancelP0Operations(reason="local",epoch=null){
  if(Number.isSafeInteger(epoch)){
    if(epoch===lastPriorityStopEpoch)return {ok:true,status:"cancelled",route:"p0-stop",duplicate:true};
    lastPriorityStopEpoch=epoch;
  }
  queueGeneration+=1;
  missionGate.clear();
  activeController?.abort();
  recoveryEngine.cancelAll();
  window.ULTRON_WORLD_CAMERAS?.stop?.();
  window.ULTRON_INTEGRATED_INTELLIGENCE?.stop?.("P0_STOP");
  window.ULTRON_SUPERVISED_AUTONOMY?.cancel?.("P0_STOP");
  window.ULTRON_MULTIMODAL?.stop?.();
  window.ULTRON_VISUAL_ORCHESTRATOR?.stop?.();
  window.ULTRON_IMMERSIVE?.stop?.();
  void window.ULTRON_DEVICES?.cancelOutstandingCommands?.();
  log("P0 STOP // cancelamento das missões e apresentações em curso confirmado. "+
    "Uma operação já enviada a outro aparelho pode terminar.");
  return {ok:true,status:"cancelled",route:"p0-stop",reason};
}
window.addEventListener("ultron:emergency-stop",event=>{
  cancelP0Operations("priority-core",event?.detail?.epoch);
});
function enqueue(message, source = "terminal", approvedMission = false) {
  if(window.ULTRON_PRIORITY?.state?.frozen)
    return Promise.resolve({ok:false,status:"blocked",route:"p0-stop",priority:"P0"});

  // Shared high-confidence social route comes before every legacy parser.
  // It never starts a mission, action planner, web search, device operation,
  // voice runtime, map or news refresh. Preserve conversational UI only.
  if(classifyJarvisTurn(message).isSocial){
    // P0 remains authoritative even for harmless greetings; never reopen UI.
    if(window.ULTRON_PRIORITY?.state?.frozen)
      return Promise.resolve({ok:false,status:"blocked",route:"p0-stop",priority:"P0"});
    const text=greetingResponse(message);
    const id=window.__ultronQuestionSequence=(Number(window.__ultronQuestionSequence)||0)+1;
    window.dispatchEvent(new CustomEvent("ultron:question-start",{detail:{id,question:message}}));
    window.dispatchEvent(new CustomEvent("ultron:answer",{detail:{
      id,text,visualContext:null,webResearch:{requested:false,used:false,sources:[]}
    }}));
    return Promise.resolve({ok:true,status:"completed",route:"local-conversation",
      results:[{route:"local-conversation",ok:true,result:{text,verified:true}}]});
  }
  // Critical local UI commands bypass generic knowledge, media and TV routers.
  if(parseSystemGlobalCommand(message)||isRingHomeCommand(message)||["clear-interface","capabilities","meteorological-close","dual-display","globe-close"].includes(parseLocalCommand(message)?.type)){
    const generation=queueGeneration;
    queue=queue.catch(()=>null).then(()=>generation!==queueGeneration
      ? {ok:false,status:"cancelled",route:"p0-stop"}:
      executeMessage(message,source,approvedMission));
    return queue;
  }
  // Self-test opens the globe only after a text command from the operator.
  // It checks JWT verification without ever reading or showing credentials.
  if(source==="terminal"&&parseJarvisOperationalSelfTest(message)){
    const generation=queueGeneration;
    queue=queue.catch(()=>null).then(async()=>{
      if(generation!==queueGeneration)
        return {ok:false,status:"cancelled",route:"operational-selftest"};
      const result=await runJarvisOperationalSelfTest({
        isCancelled:()=>generation!==queueGeneration
      });
      if(result?.status!=="cancelled")log(result.text,!result.ok);
      state.lastRoute="operational-selftest";
      return result;
    });
    return queue;
  }
  // Explicit, signed-account intelligence runs inside the same Neural Ring.
  // Do not hijack ordinary news/weather intents or handle commands via voice.
  const verifiedIntent=parseVerifiedIntelligenceCommand(message);
  if(verifiedIntent){
    const generation=queueGeneration;
    queue=queue.catch(()=>null).then(async()=>{
      if(generation!==queueGeneration)return {ok:false,status:"cancelled",route:"verified-intelligence"};
      const result=await runVerifiedIntelligenceCommand(verifiedIntent,{
        isCancelled:()=>generation!==queueGeneration
      });
      if(result?.status!=="cancelled")log(result.text,!result.ok);
      state.lastRoute="verified-intelligence";
      return result;
    });
    return queue;
  }
  // Evidence-based state is read from the 60-capability manifest; no fake
  // 100% or historical average masquerading as current production readiness.
  if(parseJarvisEvolutionCommand(message)){
    const generation=queueGeneration;
    queue=queue.catch(()=>null).then(async()=>{
      if(generation!==queueGeneration)return {ok:false,status:"cancelled",route:"acceptance-progress"};
      const result=await showJarvisEvolutionProgress({
        isCancelled:()=>generation!==queueGeneration
      });
      if(result?.status!=="cancelled")log(result.text,!result.ok);
      state.lastRoute="acceptance-progress";
      return result;
    });
    return queue;
  }
  // Pairing is a local, operator-initiated UI action, not a web search or AI reply.
  const mobilePairingIntent=parseMobilePairingIntent(message);
  if(mobilePairingIntent){
    const button=document.getElementById("btn-jarvis-pair-mobile");
    const panel=document.getElementById("jarvis-mobile-pair-card");
    if(!button||!panel){
      log("MOBILE LINK // painel de pareamento indisponível.",true);
      return Promise.resolve({ok:false,route:"communication-mobile-pairing",reason:"pairing-ui-unavailable"});
    }
    panel.scrollIntoView?.({behavior:"smooth",block:"center"});
    button.click();
    log("MOBILE LINK // solicitação de pareamento iniciada no painel; conexão ainda não confirmada.");
    return Promise.resolve({ok:true,route:"communication-mobile-pairing",status:"pairing-requested",paired:false});
  }
  // Communication controls are local UI operations, never AI or TV commands.
  const mediaClose=parseNewsVisualCloseIntent(message);
  if(mediaClose){
    const answer=window.ULTRON_NEURAL_ANSWER,news=window.ULTRON_NEURAL_NEWS;
    let result={ok:false,reason:"requested-media-not-visible"};
    if(mediaClose.type==="news"){
      if(answer?.state?.visible&&answer.state.mode==="news")result=answer.clear?.()||result;
      if(news?.state?.requested){news.hide?.();result={ok:true,closed:true};}
    }else if(answer?.state?.visible)result=answer.clearMedia?.(mediaClose.type)||result;
    log("MÍDIA // "+mediaClose.type+" // "+(result?.ok?"FECHADA":"NÃO ESTAVA ABERTA"),!result?.ok);
    return Promise.resolve({route:"communication-media-close",...result});
  }
  // Explicit regional news stays in the Neural Ring; never geocode article text.
  const regionalNewsIntent=parseRegionalNewsVisualIntent(message);
  if(regionalNewsIntent){
    const intelligence=window.ULTRON_INTELLIGENCE;
    const answer=window.ULTRON_NEURAL_ANSWER;
    if(!intelligence||typeof answer?.show!=="function"){
      log("NOTÍCIAS VISUAIS // módulo de boletim ou painel neural indisponível.",true);
      return Promise.resolve({ok:false,route:"communication-regional-news",reason:"module-unavailable"});
    }
    return (async()=>{
      let news=buildRegionalNewsVisual(intelligence.visualData,{region:regionalNewsIntent.region});
      if(!news.ok&&typeof intelligence.refresh==="function"){
        try{await intelligence.refresh({reason:"manual"});}catch{}
        news=buildRegionalNewsVisual(intelligence.visualData,{region:regionalNewsIntent.region});
      }
      if(!news.ok){
        log("NOTÍCIAS VISUAIS // nenhuma notícia regional recente com fonte confirmada; globo não alterado.",true);
        return {ok:false,route:"communication-regional-news",reason:news.reason};
      }
      answer.show("",{visual:news.visual});
      log("NOTÍCIAS VISUAIS // "+regionalNewsIntent.region.toUpperCase()+" // "+news.count+
        " notícia(s) verificadas // "+news.imageCount+" imagem(ns) de fontes.");
      return {ok:true,route:"communication-regional-news",region:news.region,
        count:news.count,imageCount:news.imageCount};
    })();
  }
  const directorIntent=parseDirectorIntent(message);
  if(directorIntent){
    const module=window.ULTRON_VISUAL_ORCHESTRATOR;
    if(!module)return Promise.resolve({ok:false,route:"communication-director",error:"Diretor visual indisponível"});
    if(directorIntent.type==="status"){
      const state=module.state,plan=module.plan?.();
      log("VISUAL // "+(state?.active?"ATIVO":"INATIVO")+" // "+(state?.scene||"SEM CENA"));
      return Promise.resolve({ok:true,route:"communication-director",state,available:plan?.available||[]});
    }
    const action=directorIntent.type==="open"?module.start?.():
      directorIntent.type==="close"?module.stop?.():
      directorIntent.type==="next"?module.next?.():
      directorIntent.type==="previous"?module.previous?.():
      module.show?.(directorIntent.scene);
    return Promise.resolve(action||{ok:false,error:"Ação visual indisponível"}).then(result=>{
      log("DIRETOR VISUAL // "+directorIntent.type+" // "+(result?.ok?"CONFIRMADO":result?.error||"NÃO CONFIRMADO"),!result?.ok);
      return {route:"communication-director",...result};
    });
  }
  const briefingIntent=parseBriefingIntent(message);
  if(briefingIntent){
    const module=window.ULTRON_INTELLIGENCE;
    if(!module)return Promise.resolve({ok:false,route:"communication-briefing",error:"Boletim indisponível"});
    const action=briefingIntent.type==="open"?module.open?.():
      briefingIntent.type==="close"?module.close?.():
      briefingIntent.type==="refresh"?module.refresh?.({reason:"manual"}):
      {ok:true,state:module.state};
    return Promise.resolve(action).then(result=>{
      const ok=briefingIntent.type==="refresh"?Boolean(result?.ok):result?.ok===true;
      log("BOLETIM // "+briefingIntent.type+" // "+(ok?"CONFIRMADO":"NÃO CONFIRMADO"),!ok);
      return {route:"communication-briefing",ok,...(result||{})};
    });
  }
  const audioIntent=parsePublicCameraAudioIntent(message);
  if(audioIntent){
    const result=window.ULTRON_WORLD_CAMERAS?.setAudio?.(audioIntent.enabled)||
      {ok:false,error:"Player público com áudio controlável não disponível"};
    log("CÂMERAS PÚBLICAS // "+(audioIntent.enabled?"ATIVAR":"DESATIVAR")+
      " ÁUDIO // "+(result?.ok?"SOLICITADO":"NÃO CONFIRMADO"),!result?.ok);
    return Promise.resolve({route:"communication-worldcam-audio",...result});
  }
  const notificationIntent=parseCommunicationNotificationIntent(message);
  if(notificationIntent){
    const module=window.JARVIS_COMM_NOTIFICATIONS;
    if(!module)return Promise.resolve({ok:false,route:"communication-notifications",error:"Notificações indisponíveis"});
    const action=notificationIntent.type==="enable"?module.enable?.({userGesture:false}):
      notificationIntent.type==="disable"?module.disable?.():
      module.status?.();
    return Promise.resolve(action).then(result=>{
      log("NOTIFICAÇÕES // "+notificationIntent.type+" // "+(result?.ok?"CONFIRMADO":result?.reason||"NÃO CONFIRMADO"),!result?.ok);
      return {route:"communication-notifications",...result};
    });
  }
  // Device diagnostics must never be intercepted by general knowledge or visual routers.
  const pluginIntent=parseAccountPluginCommand(message);
  const statusIntent=window.ULTRON_DEVICES?.parseDeviceIntent?.(message);
  if(statusIntent?.deviceType==="mobile"&&["device.status","app.list"].includes(statusIntent.command)){
    const generation=queueGeneration;
    queue=queue.catch(()=>null).then(()=>generation!==queueGeneration
      ? {ok:false,status:"cancelled",route:"p0-stop"}
      :executeMessage(message,source,approvedMission));
    return queue;
  }

  if(pluginIntent?.kind==="list" || (pluginIntent?.kind==="execute"&&pluginIntent.actionId==="storage.diagnostics")){
    log(pluginIntent.kind==="list" ? "PLUGINS // Catálogo autenticado; pesquisa genérica desativada." : "DEVICE // Diagnóstico solicitado ao Bridge Android; resposta da IA genérica desativada para este comando.");
    const generation=queueGeneration;
    queue=queue.catch(()=>null).then(()=>generation!==queueGeneration
      ? {ok:false,status:"cancelled",route:"p0-stop"}
      : executeMessage(message,source,approvedMission));
    return queue;
  }
  // Public world webcams: whitelisted text/voice commands, never private device video.
  const worldCameraIntent=window.ULTRON_WORLD_CAMERAS?.parse?.(message);
  if(worldCameraIntent)return window.ULTRON_WORLD_CAMERAS.execute(message,{source});
  // Phases XV–XIX: strict read-only commands are routed ahead of generic missions.
  const integratedIntent=window.ULTRON_INTEGRATED_INTELLIGENCE?.parse?.(message);
  if(integratedIntent)return window.ULTRON_INTEGRATED_INTELLIGENCE.execute(message,{source});
  // Phase XIV: consented bounded sequences must be checked before generic missions.
  const supervisedIntent=window.ULTRON_SUPERVISED_AUTONOMY?.parse?.(message);
  if(supervisedIntent)return window.ULTRON_SUPERVISED_AUTONOMY.execute(message,{source});
  // Phase XIII: resolve only exact whitelisted references ("isto", "essa
  // notícia", "este evento") against the currently verified visual scene.
  const contextualIntent=window.ULTRON_MULTIMODAL?.parse?.(message);
  if(contextualIntent)return window.ULTRON_MULTIMODAL.execute(message,{source});
  const immerseCommand=normalize(message).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  if(/^(?:(?:iniciar|inicie|abrir|abra|mostrar|mostre|explorar) (?:a |o )?)?(?:exploracao visual|experiencia imersiva|tour visual|tour contextual|explorar eventos)$/.test(immerseCommand)){
    return window.ULTRON_IMMERSIVE?.start?.({view:"2d"}) ||
      Promise.resolve({ok:false,error:"Módulo imersivo não disponível."});
  }
  if(/^(?:proximo evento|proximo registro|evento seguinte|avancar evento)$/.test(immerseCommand)){
    return window.ULTRON_IMMERSIVE?.next?.() ||
      Promise.resolve({ok:false,error:"Exploração não iniciada."});
  }
  if(/^(?:evento anterior|registro anterior|voltar evento)$/.test(immerseCommand)){
    return window.ULTRON_IMMERSIVE?.previous?.() ||
      Promise.resolve({ok:false,error:"Exploração não iniciada."});
  }
  if(/^(?:mudar|trocar|alterar|mostrar|mostre) (?:exploracao |visualizacao )?(?:para |em |no )?(?:mapa )?2d$/.test(immerseCommand)){
    return window.ULTRON_IMMERSIVE?.setMode?.("2d") ||
      Promise.resolve({ok:false,error:"Exploração não iniciada."});
  }
  if(/^(?:mudar|trocar|alterar|mostrar|mostre) (?:exploracao |visualizacao )?(?:para |em |no )?(?:globo )?3d$/.test(immerseCommand)){
    return window.ULTRON_IMMERSIVE?.setMode?.("3d") ||
      Promise.resolve({ok:false,error:"Exploração não iniciada."});
  }
  if(/^(?:fechar|encerrar|parar) (?:a |o )?(?:exploracao visual|experiencia imersiva|tour visual)$/.test(immerseCommand)){
    return Promise.resolve(window.ULTRON_IMMERSIVE?.close?.()||
      {ok:false,error:"Exploração não iniciada."});
  }
  const geoCommand=normalize(message).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  const geoMode=/^(?:mostre|mostrar|abra|abrir|visualize|visualizar) (?:as )?(?:prioridades|eventos catalogados|registros verificados) (?:no |em )?(mapa 2d|globo 3d)$/.exec(geoCommand)
    ||/^(?:mostre|mostrar|abra|abrir|visualize|visualizar) (?:o )?(mapa 2d|globo 3d) (?:das |dos |de )?(?:prioridades|eventos catalogados|registros verificados)$/.exec(geoCommand);
  if(geoMode){
    const mode=(geoMode[1]||"").includes("3d")?"3d":"2d";
    return window.ULTRON_CONTEXTUAL_MAP?.open?.({view:mode}) ||
      Promise.resolve({ok:false,error:"Visualização contextual não disponível."});
  }
  const contextualCommand=normalize(message).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  if(/^(?:(?:mostre|mostrar|consulte|consultar|quero ver) (?:os?|as?)? ?)?(?:alertas prioritarios|prioridades verificadas|resumo contextual|relatorio contextual|inteligencia contextual|novidades verificadas)(?: do mundo)?$/.test(contextualCommand)){
    return window.ULTRON_CONTEXTUAL?.review?.() ||
      Promise.resolve({ok:false,error:"Módulo de prioridades ainda não carregado."});
  }
  const continuityCommand=normalize(message).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  if(/^(?:(?:mostre|mostrar|consulte|consultar|verifique|verificar) (?:o )?)?(?:status|estado|relatorio|diagnostico) (?:da |de )?continuidade(?: operacional)?$/.test(continuityCommand)){
    return window.ULTRON_CONTINUITY?.report?.({force:true}) ||
      Promise.resolve({ok:false,error:"Módulo de continuidade ainda não carregado."});
  }
  if(isRecoveryReportIntent(message))return Promise.resolve(showRecoveryReport());
  if(isRecoveryCheckIntent(message))return runRecoveryChecks();
  if(isMissionReportIntent(message))return showMissionReport();
  const control = parseMissionControl(message);
  if (control?.type === "stop") {
    return Promise.resolve(cancelP0Operations("operator"));
  }
  if (control?.type === "cancel") {
    const removed = missionGate.cancel(control.code);
    log(removed ? "MISSÃO " + control.code + " descartada sem executar." : "Nenhuma missão pendente corresponde a " + control.code + ".",!removed);
    return Promise.resolve({ok:removed,status:removed?"cancelled":"not-found"});
  }
  if (control?.type === "confirm") {
    const approved = missionGate.consume(control.code);
    if (!approved) {
      log("Confirmação recusada: código inexistente, expirado ou já utilizado.",true);
      return Promise.resolve({ok:false,status:"not-found"});
    }
    return enqueue(approved.message,source + "/confirmed",true);
  }
  if(source.startsWith("voice") && lastVoiceInput.text===message && Date.now()-lastVoiceInput.at<900)return queue;
  if(source.startsWith("voice"))lastVoiceInput={text:message,at:Date.now()};
  const generation = queueGeneration;
  queue = queue
    .catch(() => null)
    .then(() => generation !== queueGeneration
      ? {ok:false,status:"cancelled",route:"p0-stop"}
      : executeMessage(message, source, approvedMission));
  return queue;
}

function intercept(event, source = "terminal") {
  const command = String(input?.value || "").trim();
  if (!command) return false;
  event?.preventDefault?.();
  event?.stopImmediatePropagation?.();
  if (input) input.value = "";
  enqueue(command, source);
  return true;
}

async function refreshUnifiedState() {
  try {
    const result = await post("/api/orchestrator/state", {}, { silent: true });
    if (result) state.lastUnifiedState = result;
    return result;
  } catch {
    return null;
  }
}

const RECOVERY_STATUS={
  "healthy":"SAUDÁVEL","degraded":"DEGRADADO","circuit-open":"CIRCUITO ABERTO",
  "checking":"VERIFICANDO","offline":"SEM INTERNET","cancelled":"CANCELADO","not-checked":"NÃO VERIFICADO"
};
function isRecoveryReportIntent(message){
  const n=normalize(message).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  return /^(?:(?:mostre|mostrar|consulte|consultar|verifique|verificar) (?:o )?)?(?:status|estado|diagnostico|relatorio) (?:da |de )?recuperacao(?: inteligente)?$/.test(n);
}
function isRecoveryCheckIntent(message){
  const n=normalize(message).replace(/^(?:jarvis|ultron)[, :]+/,"").replace(/[.!?]+$/,"").trim();
  return /^(?:verifique|verificar|reverifique|reverificar|teste|testar) (?:as )?(?:conexoes|conectividade|memoria e gateway|gateway e memoria)$/.test(n);
}
function showRecoveryReport(){
  const checks=recoveryEngine.snapshot();
  log("RECUPERAÇÃO // revalidação segura de leitura (sem reiniciar aparelhos).");
  for(const check of checks){
    const status=RECOVERY_STATUS[check.status]||check.status.toUpperCase();
    const until=check.nextCheckAt&&check.nextCheckAt>Date.now()
      ?" // próxima janela: "+new Date(check.nextCheckAt).toLocaleTimeString("pt-BR",{hour12:false})
      :"";
    log(check.service+" // "+status+" // "+check.reason+
      " // tentativas: "+check.attempts+" // falhas consecutivas: "+check.failures+until,
      check.status==="degraded"||check.status==="circuit-open");
  }
  log("Limite: até 2 consultas GET por verificação. Bloqueio após 3 verificações falhas. Nenhum comando de TV, celular, PC, pagamento ou arquivo é repetido.");
  return {ok:true,checks};
}
function runRecoveryCheck(code,{manual=false}={}){
  if(!recoveryEngine.targetCodes.includes(code))return Promise.resolve({ok:false,status:"unsupported"});
  if(recoveryReportTasks.has(code))return recoveryReportTasks.get(code);
  const task=(async()=>{
  const online=typeof navigator!=="undefined"&&navigator.onLine!==false &&
    (manual||!document.hidden);
  const result=await recoveryEngine.run(code,{online});
  if(result.skipped){
    if(result.skipped==="offline"&&manual)log("RECOVERY // navegador offline; nenhuma consulta externa executada.",true);
    return result;
  }
  state.lastRecovery={code,status:result.status,reason:result.reason,verified:result.verified,at:result.checkedAt};
  if(result.attempts>0&&result.status!=="cancelled"){
    if(result.verified===true)state.proactiveRecoveries+=1;
    else state.recoveryChecksFailed+=1;
    log("RECOVERY // "+code+" // "+(result.verified?"SERVIÇO RESPONDENDO":
      result.status==="circuit-open"?"FALHAS REPETIDAS — PAUSA DE SEGURANÇA":"NÃO CONFIRMADO")+
      " // "+result.reason+" // "+result.attempts+" tentativa(s).",!result.verified);
    // Telemetry is observational. Never send a command or secret from an alert.
    try{await window.ULTRON_TELEMETRY?.push?.({
      event:"orchestrator-recovery-check",code,verified:result.verified===true,
      result:result.status,reason:result.reason
    });}catch{}
  }
  return result;
  })();
  recoveryReportTasks.set(code,task);
  void task.then(
    ()=>{if(recoveryReportTasks.get(code)===task)recoveryReportTasks.delete(code);},
    ()=>{if(recoveryReportTasks.get(code)===task)recoveryReportTasks.delete(code);}
  );
  return task;
}
async function runRecoveryChecks(){
  const codes=recoveryEngine.targetCodes;
  const results=await Promise.all(codes.map(code=>runRecoveryCheck(code,{manual:true})));
  showRecoveryReport();
  return {ok:results.every(r=>r.verified===true),results};
}
// SELF-HEAL now means a verified, bounded read-only health check, not an
// arbitrary repair or a claim of physical device recovery.
async function safeSelfHeal(alert){
  const code=String(alert?.code||"");
  if(code==="browser-offline"){
    recoveryEngine.cancelAll();
    log("RECOVERY // navegador offline; consultas pendentes interrompidas. Sem executar ações físicas.",true);
    return;
  }
  if(!recoveryEngine.targetCodes.includes(code))return;
  await runRecoveryCheck(code);
}

function injectActivityButton() {
  const actions = document.querySelector(".quick-actions");
  if (!actions || document.getElementById("btn-orchestrator-activity")) return;
  const button = document.createElement("button");
  button.id = "btn-orchestrator-activity";
  button.textContent = "ATIVIDADE";
  button.addEventListener("click", () => enqueue("mostrar histórico do Ultron", "quick-action"));
  actions.appendChild(button);
}
function injectMissionButton(){
  const actions=document.querySelector(".quick-actions");
  if(!actions||document.getElementById("btn-orchestrator-missions"))return;
  const button=document.createElement("button");
  button.id="btn-orchestrator-missions";
  button.type="button";
  button.textContent="MISSÕES";
  button.addEventListener("click",()=>{void showMissionReport();});
  actions.appendChild(button);
}
function injectRecoveryButton(){
  const actions=document.querySelector(".quick-actions");
  if(!actions||document.getElementById("btn-orchestrator-recovery"))return;
  const button=document.createElement("button");
  button.id="btn-orchestrator-recovery";
  button.type="button";
  button.textContent="RECUPERAÇÃO";
  // Mobile quick-actions can cancel click while the strip snaps. Use one
  // pointerdown for touch/pen and retain click for keyboard/mouse.
  let touchAt=0;
  button.addEventListener("pointerdown",(event)=>{
    if(event.pointerType==="mouse"||event.button!==0)return;
    touchAt=Date.now();
    showRecoveryReport();
  });
  button.addEventListener("click",()=>{
    if(Date.now()-touchAt<800)return;
    showRecoveryReport();
  });
  actions.appendChild(button);
}

// Capture diagnostic commands at document level before legacy command handlers.
// A terminal command must not fall through to the generic /api/ai search pipeline.
function captureAndroidDiagnostic(event){
  const isClick=event.type==="click";
  if(isClick){if(!sendButton||!sendButton.contains(event.target))return;}
  else if(event.key!=="Enter"||event.shiftKey||!input?.contains(event.target))return;
  const command=String(input?.value||"").trim();
  const intent=parseAccountPluginCommand(command);
  if(!(intent?.kind==="list" || (intent?.kind==="execute"&&intent.actionId==="storage.diagnostics")))return;
  event.preventDefault();event.stopImmediatePropagation();event.stopPropagation();
  if(input)input.value="";
  log(intent.kind==="list" ? "PLUGINS // Lista capturada antes do roteador de IA." : "DEVICE // Diagnóstico capturado antes do roteador de IA.");
  void enqueue(command,"terminal");
}
document.addEventListener("click",captureAndroidDiagnostic,true);
document.addEventListener("keydown",captureAndroidDiagnostic,true);
sendButton?.addEventListener("click", (event) => intercept(event, "terminal"), true);
input?.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey) return;
  intercept(event, "terminal");
}, true);

window.addEventListener("ultron:proactive-alert",(event)=>{
  void safeSelfHeal(event.detail||{}).catch(()=>log("RECOVERY // falha interna na verificação de leitura.",true));
});
window.addEventListener("online",()=>{
  // Recheck only fixed GET /api/health probes, not the original device action.
  void runRecoveryChecks();
  void refreshUnifiedState();
});
window.addEventListener("ultron:voice-command", (event) => {
  // No external voice event may bypass text-only maintenance, including
  // previously paired Android/gesture producers.
  if(window.JARVIS_AUDIO_POLICY?.enabled===false)return;
  const command = String(event?.detail?.command || event?.detail?.text || "").trim();
  if (command) enqueue(command, "voice-event");
});

window.ULTRON_ORCHESTRATOR = {
  version: "4.69.0",
  understand:classifyOperatorTurn,
  previewAgents:planAgents,
  get taskContext(){return TASK_CONTEXT?.snapshot()||null;},
  get pendingMission(){return missionGate.snapshot();},
  stop(){return enqueue("PARE","operator");},
  execute: enqueue,
  history: showHistory,
  missions:showMissionReport,
  recovery:showRecoveryReport,
  checkRecovery:runRecoveryChecks,
  get recoveryHealth(){return recoveryEngine.snapshot();},
  get missionJournal(){return missionJournal.list();},
  refreshState: refreshUnifiedState,
  get state() { return { ...state }; }
};

injectActivityButton();
injectMissionButton();
injectRecoveryButton();
setTimeout(refreshUnifiedState, 3500);
setInterval(refreshUnifiedState, 30000);
log("TOTAL INTEGRATION CORE v4.27.0 // READY.");
