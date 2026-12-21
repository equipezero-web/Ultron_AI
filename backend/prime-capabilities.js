import {PRIME_NAME,PRIME_MODULES} from "./prime-architecture.js";

/**
 * Prime reports only capabilities actually exposed by the dedicated web UI.
 * The classic J.A.R.V.I.S. command-center has separate controls and telemetry.
 * A D1 database binding is not evidence of connected cameras or devices.
 */
export function primeCapabilityReport(message){
  const q=String(message||"").toLocaleLowerCase("pt-BR");
  const wantsCamera=/(?:câmera|camera|webcam|filmagem|vídeo|video)/i.test(q);
  const wantsGlobe=/(?:globo|globe|terra 3d|earth|planeta|mapa holográfico|mapa holografico)/i.test(q);
  const wantsVoice=/(?:microfone|escuta|voz|falar|conversar por áudio|conversar por audio)/i.test(q);
  const wantsDevices=/(?:dispositiv|celular|aparelho|conectar|parear)/i.test(q);
  const sections=[
    "No "+PRIME_NAME+", você pode conversar por texto, usar o Canvas e abrir a área World pelo cabeçalho.",
    "O World oferece visualização 3D da Terra, conforme compatibilidade do navegador, e um catálogo de câmeras públicas. Cada transmissão precisa ser iniciada pelo usuário e depende do provedor externo; não há confirmação automática de sinal ao vivo."
  ];
  if(wantsGlobe)sections.push("Para abrir o globo, selecione 'Globo' no topo do Prime ou peça 'Jarvis, abra o globo'.");
  if(wantsCamera)sections.push("Para consultar webcams públicas, selecione 'Câmeras' no topo ou peça para mostrar as câmeras mundiais. Isso não fornece acesso a câmeras privadas.");
  if(wantsVoice)sections.push("O Prime está em modo texto: microfone, reconhecimento de voz e fala sintetizada não estão ativados nesta interface.");
  if(wantsDevices)sections.push("Controle remoto de dispositivos pessoais exige integração e permissões específicas; não foi habilitado pelo catálogo de câmeras públicas.");
  if(!wantsCamera&&!wantsGlobe&&!wantsVoice&&!wantsDevices){
    sections.push("A arquitetura prevê seis módulos: "+PRIME_MODULES.map(x=>x.name).join(", ")+". Nem todos estão homologados.");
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
