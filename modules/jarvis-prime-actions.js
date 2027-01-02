// Deterministic, allowlisted intent router for reversible Prime UI/read actions.
// No model output, URL, raw coordinates or executable code is accepted as a tool.
const normalize=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const clean=s=>String(s??"").trim().replace(/[.!?,;]+$/,"").replace(/\s+(?:por (?:gentileza|favor)|agora|para mim|pra mim|ao vivo)$/i,"").trim();
const location=s=>clean(s).replace(/^(?:(?:o |um )?estado de|(?:a |uma )?cidade de|o pais de|país de|pais de)\s+/i,"").slice(0,160);
const sensitive=/\b(?:privad[ao]s?|particular(?:es)?|celular|telefone|smartphone|notebook|computador|webcam local|camera local|ip|rtsp|minha|meu|quarto|banheiro|apartamento|residencia)\b/;
export function classifyPrimeAction(message,context={}){
  let raw=String(message??"").trim().replace(/^(?:(?:oi|ola|olá|ei)\s+)?(?:j\.?\s*a\.?\s*r\.?\s*v\.?\s*i\.?\s*s\.?|ultron)(?:\s+prime)?[\s,:.-]+/i,"").trim();
  raw=raw.replace(/^(?:por favor|por gentileza)[,\s]+/i,"").replace(/^(?:eu\s+)?(?:quero que (?:voce|você)|pode|poderia|consegue|gostaria de|quero)\s+/i,"");
  const q=normalize(raw);
  if(!q||q.length>350||/^(?:nao\b|nunca\b|como\b|por que\b|porque\b|o que\b|e se\b|se\b|qual camera\b|explique\b|ensine\b)/.test(q))return null;
  if(/\b(?:codigo|programar|programacao|desenvolver|criar um site|criar uma pagina|tutorial|documentacao|implementar|comprar|fotografar|fotografia|modelo de camera)\b/.test(q))return null;
  const gateways=/\b(?:gateways?|provedores?(?: de ia)?|modelos de ia)\b/.test(q);
  if(gateways&&/\b(?:online|offline|ativos?|disponiveis?|funcionando|status|estado|diagnostico|saude|conectad[oa]s?)\b/.test(q))return {type:"gateways"};
  const routeProfile=/\\b(?:a pe|caminhando|caminhada)\\b/.test(q)?"walking":
    /\\b(?:bicicleta|bike|ciclismo)\\b/.test(q)?"cycling":"driving";
  const routeText=raw.replace(/\\s+(?:a p[eé]|caminhando|caminhada|de bicicleta|de bike|ciclismo)$/i,"");
  const routeMatch=routeText.match(/^(?:trace|tracar|crie|criar|calcule|calcular|monte|montar|gere|gerar|planeje|planejar)\\s+(?:uma?\\s+)?rota\\s+(?:de|entre)\\s+(.+?)\\s+(?:at[eé]|para|e)\\s+(.+)$/i);
  if(routeMatch){
    const origin=location(routeMatch[1]),destination=location(routeMatch[2]);
    if(origin.length>=2&&destination.length>=2&&origin.length<=160&&destination.length<=160)
      return {type:"route",provider:"mapbox",origin,destination,profile:routeProfile};
  }
  if(/^(?:fech[ae]r?|encerre|oculte|sair d[oa]s?)\s+(?:(?:o|a|as|os)\s+)?(?:globo|sat[eé]lite|cameras|webcams|painel mundial)\b/.test(q)){
    if(sensitive.test(q))return null;
    return {type:"close-world"};
  }
  const action=/^(?:abr(?:a|e|ir)|mostr(?:e|ar|a)|exib(?:a|ir|e)|visualiz(?:e|ar|a)|ver|veja|acess(?:e|ar|a)|busc(?:a|ar|que)|pesquis(?:e|ar|a)|localiz(?:e|ar|a)|ativ(?:e|ar|a)|entr(?:e|ar|a)|naveg(?:ue|ar|a)|foc(?:ar|a|e)|aproxim(?:e|ar|a)|zoom|centr(?:e|ar|alize|alizar)|v[áa]|ir)\b/.test(q);
  if(!action)return null;
  if(/\b(?:cameras?|webcams?)\b/.test(q)){
    if(sensitive.test(q))return null;
    const match=raw.match(/\b(?:c[aâ]meras?|webcams?)\s+(?:(?:p[uú]blicas?|mundiais?|ao vivo)\s+)*(?:de|do|da|em|no|na|dos|das)\s+(.+)/i);
    const term=match?clean(match[1]):"";
    return {type:"cameras",search:/^(?:mundo|planeta|todo o mundo|todos os paises)$/i.test(normalize(term))?"":term.slice(0,120)};
  }
  const satellite=/\b(?:satelite|mapbox|imagens? de satelite|visao orbital)\b/.test(q);
  const globe=/\b(?:globo(?: terrestre)?|terra 3d|planeta terra|globe 3d|mapa)\b/.test(q);
  const navigation=/^(?:aproxim(?:e|ar|a)|zoom|centr(?:e|ar|alize|alizar)|foc(?:ar|a|e)|localiz(?:e|ar|a)|v[áa]|ir|naveg(?:ue|ar|a))\b/.test(q);
  if(satellite||globe||(navigation&&(context.mode==="globe"&&context.opened||/^(?:aproxim|zoom|centr|foc)/.test(q)))){
    let place="";
    const after=raw.match(/\b(?:sat[eé]lite|mapbox|globo(?: terrestre)?(?: 3d)?|terra 3d|planeta terra|mapa)[,\s]+(?:d[eoas]|em|n[oa]|numa?|para|sobre|at[eé])\s+(.+)/i);
    if(after)place=location(after[1]);
    else if(satellite){
      const before=raw.match(/^(?:mostr\w*|exib\w*|visualiz\w*|ver|localiz\w*|busc\w*|abr\w*)\s+(.+?)\s+(?:no|em|pelo|por)\s+(?:o\s+)?(?:sat[eé]lite|mapbox|modo sat[eé]lite)\b/i);
      if(before)place=location(before[1]);
    }
    else if(navigation){
      let tail=raw.replace(/^(?:aproxim\w*|zoom|centr\w*|foc\w*|localiz\w*|v[áa]|ir|naveg\w*)\s*/i,"");
      tail=tail.replace(/^(?:em|no|na|de|do|da|para|at[eé])\s+/i,"");
      if(!/^(?:o |a )?(?:globo|mapa|sat[eé]lite|mapbox)\b/i.test(tail))place=location(tail);
    }
    if(satellite||place)return {type:"globe",provider:"mapbox",location:place,zoom:navigation};
    return {type:"globe"};
  }
  return null;
}

export const GATEWAY_DIAGNOSTIC_QUERY="Qual é o status dos provedores de IA?";
export function formatGatewayDiagnostics(diagnostic){
  const report=diagnostic?.providerDiagnostics;
  if(!Array.isArray(report?.providers))return null;
  const scope=report.sharedStorage?"registros compartilhados":"observações locais";
  const rows=report.providers.filter(x=>typeof x.provider==="string"&&typeof x.state==="string");
  if(!rows.length)return null;
  return "Diagnóstico dos gateways de IA ("+scope+", últimos "+(Number(report.windowMinutes)||15)+" minutos):\n\n"+
    rows.map(x=>"- "+x.provider+": "+x.state+(x.lastObservedAt?" · "+x.lastObservedAt:"")).join("\n")+
    "\n\nSucesso observado indica uma resposta recente; não garante que o gateway esteja online neste instante. Sem observações não significa offline. Nenhum teste ativo foi realizado.";
}
