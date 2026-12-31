import assert from "node:assert/strict";
import {listMultiAgentNetwork,buildMultiAgentPlan} from "../backend/multi-agent-network.js";

const network=listMultiAgentNetwork();
assert.equal(network.counts.specialistRoles,18);
assert.equal(network.counts.departments,6);
assert.equal(network.agents.length,18);
assert.equal(new Set(network.agents.map(agent=>agent.id)).size,18);
assert.equal(network.coordinator.id,"prime-central");
assert.ok(network.agents.every(agent=>agent.readiness==="catalogued"));
assert.ok(network.agents.every(agent=>agent.execution==="not-an-independent-process"));

const casual=buildMultiAgentPlan("Oi Jarvis, tudo bem?");
assert.equal(casual.dispatched,false);
assert.equal(casual.agents.length,0);
assert.equal(casual.reason,"NO_RESEARCH_INTENT");

const current=buildMultiAgentPlan("Investigue profundamente a situação atual da guerra e ataques internacionais, com fontes e cronologia");
assert.equal(current.dispatched,false);
assert.equal(current.execution,"planning-only");
const ids=new Set(current.agents.map(agent=>agent.id));
for(const id of ["scout","global","expansion","deep-research","history","verification","credibility","sentinel","analysis","geo","report","quality"])
  assert.ok(ids.has(id),id+" should be selected for a broad current conflict investigation");
assert.ok(current.agents.length<=14);
assert.equal(current.currentStatusRequired,true);

const economy=buildMultiAgentPlan("Analise a situação econômica atual, inflação e tendências do mercado");
const economyIds=new Set(economy.agents.map(agent=>agent.id));
assert.ok(economyIds.has("economy"));
assert.ok(economyIds.has("trend"));
assert.ok(economyIds.has("forecast")===false);
assert.equal(economy.dispatched,false);

const history=buildMultiAgentPlan("Explique a história e os antecedentes da Revolução Francesa");
assert.ok(history.agents.some(agent=>agent.id==="history"));
assert.equal(history.currentStatusRequired,false);

const limited=buildMultiAgentPlan("Pesquise tudo sobre ciência e tecnologia", {maxAgents:4});
assert.ok(limited.agents.length<=4);
assert.equal(limited.limits.independentProcesses,false);

console.log("MULTI-AGENT NETWORK PASS: 18 catalogued specialist roles, six departments, adaptive plans, honest execution states");
