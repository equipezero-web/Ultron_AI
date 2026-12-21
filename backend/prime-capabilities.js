import {PRIME_NAME,PRIME_MODULES} from "./prime-architecture.js";

/**
 * Prime reports only capabilities actually exposed by the dedicated web UI.
 * The classic J.A.R.V.I.S. command-center has separate controls and telemetry.
 * A D1 database binding is not evidence of connected cameras or devices.
 */
export function primeCapabilityReport(message){
  const q=String(message||"").toLocaleLowerCase("pt-BR");
  const wantsCamera=/(?:câmera|camera|webcam|filmagem|vídeo|video|microfone|escuta)/i.test(q);
  const wantsGlobe=/(?:globo|globe|terra 3d|earth|planeta|mapa holográfico|mapa holografico)/i.test(q);
  const wantsVoice=/(?:voz|falar|conversar por áudio|conversar por audio)/i.test(q);
  const wantsDevices=/(?:dispositiv|celular|aparelho|conectar|parear)/i.test(q);
  const sections=[
    "No "+PRIME_NAME+", você já pode conversar por texto, manter o histórico local e abrir respostas ou código no Canvas editável.",
    "Os módulos de inteligência e memória usam o backend existente, mas as integrações avançadas ainda precisam de validação específica."
  ];
  if(wantsCamera||wantsGlobe||wantsVoice||wantsDevices){
    const missing=[];
    if(wantsCamera)missing.push("acesso a câmeras e microfone");
    if(wantsGlobe)missing.push("globo 3D");
    if(wantsVoice)missing.push("conversação por voz");
    if(wantsDevices)missing.push("controle de dispositivos");
    sections.push("Nesta interface Prime, "+missing.join(", ")+" ainda não "+(missing.length===1?"está integrado e verificado":"estão integrados e verificados")+". O painel clássico do J.A.R.V.I.S. é uma interface separada e pode conter módulos próprios; isso não comprova que funcionem no Prime.");
    sections.push("Posso ajudar a planejar a integração, mas não vou afirmar que ativei dispositivos ou câmeras sem uma conexão e autorização comprovadas.");
  }else{
    sections.push("A arquitetura prevê seis módulos: "+PRIME_MODULES.map(x=>x.name).join(", ")+". Nem todos estão concluídos.");
  }
  return sections.join("\n\n");
}
export function isPrimeCapabilityQuestion(message){
  const q=String(message||"").toLocaleLowerCase("pt-BR").trim();
  // Only direct introspection of Prime capabilities; avoid hijacking ordinary
  // public research or device troubleshooting questions.
  return /(?:quais? (?:são |as |são as )?(?:suas |tuas )?(?:funções|funcionalidades|capacidades)|o que (?:você|tu|jarvis|prime) (?:faz|consegue|pode fazer)|(?:habilitar|ativar|acessar|abrir|conectar|controlar|usar|ver) (?:a |o |as |os |minha |meu )?(?:câmera|camera|webcam|globo|microfone|dispositivos)|(?:câmeras|cameras|globo|microfone|devicebridge|visualcontext).*(?:ativ|funcion|acesso|conect|disponív|disponiv))/i.test(q)
    || /^(?:você|tu) (?:tem|possui) (?:acesso (?:ao|à|a)|integração com) (?:o |a )?(?:globo|câmera|camera|dispositivos|microfone)/i.test(q);
}
