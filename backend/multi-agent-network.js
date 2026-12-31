/**
 * J.A.R.V.I.S. Prime multi-agent network, phase 1.
 *
 * These are specialist roles coordinated by one core, not 18 independent
 * processes or 18 separate model calls. The network planner is advisory:
 * real execution remains behind the existing authenticated, allowlisted
 * service adapters. Never report a role as online merely because it is catalogued.
 */
const DEPARTMENTS = Object.freeze([
  { id: "discovery", name: "Pesquisa e descoberta" },
  { id: "investigation", name: "Investigação e documentação" },
  { id: "verification", name: "Verificação e segurança informacional" },
  { id: "analysis", name: "Análise e inteligência" },
  { id: "specialists", name: "Especialistas temáticos" },
  { id: "synthesis", name: "Consolidação e apresentação" }
]);

const AGENTS = Object.freeze([
  { id: "scout", name: "Scout Agent", department: "discovery", responsibility: "Localizar fontes, mecanismos de pesquisa e informações relacionadas.", triggers: /\b(pesquis\w*|busc\w*|procur\w*|notici\w*|investig\w*)\b/i, service: "web-research" },
  { id: "global", name: "Global Agent", department: "discovery", responsibility: "Ampliar a pesquisa para idiomas, países e regiões diferentes.", triggers: /\b(mundo|global|internacional|pa[ií]ses|exterior|globalmente)\b/i, service: "web-research" },
  { id: "expansion", name: "Expansion Agent", department: "discovery", responsibility: "Gerar consultas alternativas e encontrar lacunas de cobertura.", triggers: /\b(tudo|completo|profundo|amplie|detalhad\w*|exaustiv\w*)\b/i, service: "research-planning" },
  { id: "deep-research", name: "Deep Research Agent", department: "investigation", responsibility: "Aprofundar descobertas e seguir evidências até fontes de origem.", triggers: /\b(investig\w*|aprofund\w*|detalhad\w*|evid[eê]ncia\w*)\b/i, service: "web-research" },
  { id: "document", name: "Document Agent", department: "investigation", responsibility: "Localizar documentos oficiais, relatórios, estudos e registros.", triggers: /\b(document\w*|relat[oó]rio\w*|pdf|estudo\w*|registro\w*|comunicado\w*)\b/i, service: "web-research" },
  { id: "history", name: "History Agent", department: "investigation", responsibility: "Reconstruir antecedentes e cronologias históricas.", triggers: /\b(hist[oó]ria|hist[oó]rico|antecedente\w*|cronologia|linha do tempo)\b/i, service: "web-research" },
  { id: "verification", name: "Verification Agent", department: "verification", responsibility: "Confrontar afirmações com evidências e confirmações independentes.", triggers: /\b(confirme|verifi\w*|comprove|verdade|confirmad\w*|ataque\w*|guerra|conflito\w*)\b/i, service: "evidence-review" },
  { id: "credibility", name: "Credibility Agent", department: "verification", responsibility: "Avaliar autoria, transparência, independência e qualidade das fontes.", triggers: /\b(fonte\w*|confi[aá]vel|credibilidade|imprensa|ve[ií]culo\w*)\b/i, service: "evidence-review" },
  { id: "sentinel", name: "Sentinel Agent", department: "verification", responsibility: "Detectar contradições, manipulação e alegações sem sustentação.", triggers: /\b(boato\w*|fake news|desinforma\w*|manipula\w*|falso\w*|fraude\w*)\b/i, service: "evidence-review" },
  { id: "analysis", name: "Analysis Agent", department: "analysis", responsibility: "Interpretar dados e relacionar descobertas sem extrapolar evidências.", triggers: /\b(analise|an[aá]lise|impacto\w*|situa[cç][aã]o|explique|por que|consequ[eê]ncia\w*)\b/i, service: "core-reasoning" },
  { id: "trend", name: "Trend Agent", department: "analysis", responsibility: "Identificar tendências, padrões e mudanças ao longo do tempo.", triggers: /\b(tend[eê]ncia\w*|evolu[cç][aã]o|mudan[cç]as|aument\w*|queda\w*|crescimento)\b/i, service: "trend-intelligence" },
  { id: "forecast", name: "Forecast Agent", department: "analysis", responsibility: "Construir cenários possíveis, claramente separados de fatos.", triggers: /\b(previs[aã]o|futuro|cen[aá]rio\w*|possibilidade\w*|proje[cç][aã]o\w*)\b/i, service: "forecast-services" },
  { id: "geo", name: "Geo Agent", department: "specialists", responsibility: "Relacionar acontecimentos a territórios, fronteiras e localização.", triggers: /\b(onde|localiza[cç][aã]o|territ[oó]rio\w*|fronteira\w*|mapa|geogr[aá]fic\w*)\b/i, service: "geospatial-services" },
  { id: "science", name: "Science Agent", department: "specialists", responsibility: "Investigar ciência, tecnologia e publicações acadêmicas.", triggers: /\b(ci[eê]ncia|cient[ií]fic\w*|pesquisa acad[eê]mica|tecnologia|experimento\w*|estudo\w*)\b/i, service: "web-research" },
  { id: "economy", name: "Economy Agent", department: "specialists", responsibility: "Analisar indicadores econômicos, mercados e impactos financeiros.", triggers: /\b(economia|econ[oô]mic\w*|mercado\w*|infla[cç][aã]o|juros|pib|com[eé]rcio)\b/i, service: "economic-data" },
  { id: "memory", name: "Memory Agent", department: "synthesis", responsibility: "Recuperar contexto anterior pertinente com isolamento por operador.", triggers: /\b(continu\w*|anterior\w*|hist[oó]rico|j[aá] pesquis\w*|mem[oó]ria)\b/i, service: "operator-memory" },
  { id: "report", name: "Report Agent", department: "synthesis", responsibility: "Organizar resposta, fontes, cronologia e conclusões em relatório.", triggers: /\b(relat[oó]rio|organize|organizado|resumo|cronologia|fontes)\b/i, service: "response-synthesis" },
  { id: "quality", name: "Quality Agent", department: "synthesis", responsibility: "Revisar completude, coerência, atualidade, citações e incertezas.", triggers: /\b(qualidade|revise|revis[aã]o|verifique tudo|complete|completo)\b/i, service: "response-quality" }
]);

const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const isCurrent = text => /\b(agora|hoje|atual|atualmente|recente\w*|ontem|esta semana|dezembro|2026|2027)\b/i.test(text);
const isResearch = text => /\b(pesquis\w*|busc\w*|procur\w*|investig\w*|notici\w*|informa[cç][aã]o\w*|situa[cç][aã]o|aconteceu|ataque\w*|guerra|conflito\w*|explique|analise|an[aá]lise)\b/i.test(text);

export function listMultiAgentNetwork() {
  return {
    version: "1.0.0",
    coordinator: { id: "prime-central", name: "J.A.R.V.I.S. Prime Central Intelligence", role: "Planejar, selecionar especialistas, consolidar evidências e controlar a entrega." },
    departments: DEPARTMENTS,
    agents: AGENTS.map(({ id, name, department, responsibility, service }) => ({
      id, name, department, responsibility, service,
      readiness: "catalogued",
      execution: "not-an-independent-process"
    })),
    counts: { departments: DEPARTMENTS.length, specialistRoles: AGENTS.length },
    executionPolicy: "shared-runtime-authenticated-allowlisted-adapters",
    limitations: [
      "Os 18 especialistas são papéis lógicos no runtime compartilhado, não 18 processos ou modelos independentes.",
      "O catálogo não comprova que cada serviço externo esteja configurado ou disponível.",
      "A execução real continua limitada aos adaptadores existentes, autenticados e permitidos."
    ]
  };
}

export function buildMultiAgentPlan(message, { maxAgents = 10 } = {}) {
  const raw = String(message || "").trim().slice(0, 2000);
  const text = normalize(raw);
  if (!text || !isResearch(text)) {
    return { advisory: true, dispatched: false, reason: "NO_RESEARCH_INTENT", coordinator: "prime-central", departments: [], agents: [], execution: "planning-only" };
  }

  const selected = new Set(["scout", "analysis", "report", "quality"]);
  for (const agent of AGENTS) if (agent.triggers.test(text)) selected.add(agent.id);
  if (isCurrent(text)) ["global", "expansion", "verification", "credibility", "sentinel"].forEach(id => selected.add(id));
  if (/\b(guerra|conflito|ataque|crise|diplomac\w*|governo|presidente)\b/i.test(text)) ["global", "geo", "history", "verification", "credibility"].forEach(id => selected.add(id));
  if (/\b(tudo|completo|profundo|detalhad\w*|investig\w*)\b/i.test(text)) ["expansion", "deep-research", "document", "verification", "credibility", "sentinel"].forEach(id => selected.add(id));

  const chosen = AGENTS.filter(agent => selected.has(agent.id)).slice(0, Math.max(4, Math.min(14, Number(maxAgents) || 10)));
  return {
    advisory: true,
    dispatched: false,
    reason: "RESEARCH_INTENT",
    coordinator: "prime-central",
    execution: "planning-only",
    currentStatusRequired: isCurrent(text),
    departments: [...new Set(chosen.map(agent => agent.department))],
    agents: chosen.map((agent, index) => ({
      order: index + 1,
      id: agent.id,
      name: agent.name,
      department: agent.department,
      service: agent.service,
      readiness: "catalogued",
      status: "planned",
      task: agent.responsibility
    })),
    limits: { maxAgents: Math.max(4, Math.min(14, Number(maxAgents) || 10)), independentProcesses: false }
  };
}
