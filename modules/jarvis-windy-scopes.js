// Fixed public regional queries. Never accept arbitrary coordinates, URLs, or
// user/device location. The API key stays in the Worker.
const item=(id,label,params,aliases)=>Object.freeze({id,label,params:Object.freeze(params),aliases:Object.freeze(aliases)});
export const WINDY_SCOPES=Object.freeze([
 item("world","Mundo · seleção internacional",{countries:"BR,JP,CN,US,IL,FR,GB,AU,CA,ZA"},["mundo","mundiais","todos","global"]),
 item("br","Brasil",{countries:"BR"},["brasil","brazil"]),
 item("recife","Recife e região",{nearby:"-8.05,-34.9,75"},["recife","pernambuco"]),
 item("jp","Japão",{countries:"JP"},["japao","japan"]),
 item("tokyo","Tóquio e região",{nearby:"35.68,139.69,50"},["toquio","tokyo"]),
 item("cn","China",{countries:"CN"},["china"]),
 item("shanghai","Xangai e região",{nearby:"31.23,121.47,50"},["xangai","shanghai"]),
 item("us","Estados Unidos",{countries:"US"},["estados unidos","eua","usa","united states"]),
 item("nyc","Nova York e região",{nearby:"40.71,-74.01,50"},["nova york","new york"]),
 item("il","Israel",{countries:"IL"},["israel"]),
 item("jerusalem","Jerusalém e região",{nearby:"31.77,35.21,35"},["jerusalem"]),
 item("fr","França",{countries:"FR"},["franca","france","paris"]),
 item("pt","Portugal",{countries:"PT"},["portugal","lisboa"]),
 item("gb","Reino Unido",{countries:"GB"},["reino unido","londres","london"]),
 item("au","Austrália",{countries:"AU"},["australia","sydney"]),
 item("ca","Canadá",{countries:"CA"},["canada"]),
 item("za","África do Sul",{countries:"ZA"},["africa do sul"]),
 item("kr","Coreia do Sul",{countries:"KR"},["coreia do sul","seul","seoul"]),
 item("de","Alemanha",{countries:"DE"},["alemanha","germany"]),
 item("it","Itália",{countries:"IT"},["italia","italy"]),
 item("is","Islândia",{countries:"IS"},["islandia","iceland"])
]);
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export const windyScope=id=>WINDY_SCOPES.find(v=>v.id===id)||null;
export function scopeFromSearch(query){
  const s=norm(query);if(!s)return windyScope("world");
  // Prefer a specific city over its enclosing country if both are named.
  const specific=[...WINDY_SCOPES].sort((a,b)=>Number(Boolean(b.params.nearby))-Number(Boolean(a.params.nearby)));
  return specific.find(v=>v.aliases.some(a=>s===a||s.split(/[,;]+/).some(part=>part.trim()===a)))||null;
}
export function safeWindyUrl(value){
  try{if(typeof value!=="string"||value!==value.trim())return null;const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(u.hostname==="windy.com"||u.hostname.endsWith(".windy.com"))?value:null;}catch{return null;}
}
