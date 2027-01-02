// Strict read-only compound command: diagnose the system, then open the real global map.
export function parseSystemGlobalCommand(value){
 const q=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .toLowerCase().trim().replace(/^(?:jarvis|j\.a\.r\.v\.i\.s\.?|ultron)[, :!?\s]+/,"")
  .replace(/[.!?]+$/,"").replace(/\s+/g," ").trim();
 if(!q||q.length>260||/^(?:nao|nunca|como |por que|porque|e se |se )/.test(q))return null;
 const pattern=/^(?:por favor )?(?:apresente|apresentar|mostre|mostrar|exiba|exibir|informe|informar) (?:o )?(?:estado|status|diagnostico) (?:do|dos|da|das) sistemas? e (?:abra|abrir|mostre|mostrar|exiba|exibir) (?:(?:a|o) )?(?:inteligencia mundial|inteligencia global|global intelligence|monitoramento mundial|monitoramento global) (?:no )?(?:globo 3d|mapa 3d|globo)$/;
 if(!pattern.test(q))return null;
 return {type:"system-global-composite",view:"3d",region:"world",category:"all"};
}
