import {renderMarkdown} from "./ultron-prime-markdown.js";

const MAX_DOC=120000;
const KEY="ultron-prime-canvas-v1";
const TYPES=new Set(["document","html","css","javascript","typescript","python","java","json","text"]);
const $=id=>document.getElementById(id);
const clean=v=>String(v||"").slice(0,MAX_DOC);
const typeOf=language=>{
  const s=String(language||"").toLowerCase();
  return s==="html"||s==="htm"?"html":s==="css"?"css":s==="javascript"||s==="js"?"javascript":s==="typescript"||s==="ts"?"typescript":s==="python"||s==="py"?"python":s==="java"?"java":s==="json"?"json":s==="markdown"||s==="md"?"document":"text";
};
function initial(){return {title:"Documento sem título",kind:"document",content:"",versions:[]};}
function restore(id){
  if(!id)return initial();
  try{
    const all=JSON.parse(localStorage.getItem(KEY)||"{}");
    const v=all[id];if(!v||!TYPES.has(v.kind))return initial();
    return {title:String(v.title||"Documento sem título").slice(0,100),kind:v.kind,
      content:clean(v.content),
      versions:Array.isArray(v.versions)?v.versions.slice(-12).map(x=>({
        content:clean(x.content),savedAt:String(x.savedAt||"")})):[]};
  }catch{return initial();}
}
function remember(id,doc){
  if(!id)return;
  try{
    const all=JSON.parse(localStorage.getItem(KEY)||"{}");
    all[id]={title:doc.title,kind:doc.kind,content:clean(doc.content),
      versions:doc.versions.slice(-12)};
    const keys=Object.keys(all);while(keys.length>40){delete all[keys.shift()];}
    localStorage.setItem(KEY,JSON.stringify(all));
  }catch{$("canvas-state").textContent="Armazenamento local indisponível";}
}
function download(name,data,mime){
  const blob=new Blob([data],{type:mime});
  const href=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=href;
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
function safePreviewDoc(content,kind){
  // Sandbox has a unique origin, blocked network, navigation and form submits.
  // Preview is isolated; code is never run in the parent conversation page.
  const csp="<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'\">";
  if(kind==="html")return "<!doctype html><html><head>"+csp+"<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head><body>"+content+"</body></html>";
  if(kind==="css")return "<!doctype html><html><head>"+csp+"<style>"+content.replace(/<\/style/gi,"<\\/style")+"</style></head><body><h1>Prévia do estilo</h1><p>Texto e elementos de exemplo.</p><button>Botão exemplo</button></body></html>";
  if(kind==="javascript"){
    const safe=content.replace(/<\/script/gi,"<\\/script");
    return "<!doctype html><html><head>"+csp+"</head><body><p>JavaScript em prévia isolada. Acesso à rede bloqueado.</p><script>"+safe+"</script></body></html>";
  }
  return "";
}
export function createPrimeCanvas({chatId,onAskAI}={}){
  let id=chatId||null,doc=restore(id),opened=false,revisionTimer=null;
  const el=$("prime-canvas"),editor=$("canvas-editor"),title=$("canvas-title"),kind=$("canvas-type"),preview=$("canvas-preview");
  const state=$("canvas-state"),status=$("canvas-status");
  const persist=()=>{remember(id,doc);status.textContent="Salvo neste navegador";};
  const snapshot=()=>{
    if(doc.versions.at(-1)?.content===doc.content)return;
    doc.versions.push({content:doc.content,savedAt:new Date().toISOString()});
    doc.versions=doc.versions.slice(-12);persist();updateHistory();
  };
  function updateHistory(){
    const select=$("canvas-version");select.replaceChildren();
    const blank=document.createElement("option");blank.value="";blank.textContent="Histórico de versões";select.append(blank);
    doc.versions.forEach((v,i)=>{
      const opt=document.createElement("option");opt.value=String(i);
      opt.textContent="Versão "+(i+1)+" · "+new Date(v.savedAt).toLocaleString("pt-BR");
      select.append(opt);
    });
    select.value="";
  }
  function updatePreview(){
    preview.replaceChildren();
    if(doc.kind==="html"||doc.kind==="css"||doc.kind==="javascript"){
      const frame=document.createElement("iframe");frame.title="Prévia isolada do Canvas";
      frame.setAttribute("sandbox","allow-scripts");frame.setAttribute("referrerpolicy","no-referrer");
      frame.srcdoc=safePreviewDoc(doc.content,doc.kind);
      preview.append(frame);return;
    }
    const body=document.createElement("div");body.className="canvas-document";
    if(doc.kind==="document")renderMarkdown(body,doc.content);
    else body.textContent=doc.content;
    preview.append(body);
  }
  function sync(){
    title.value=doc.title;kind.value=doc.kind;editor.value=doc.content;
    $("canvas-length").textContent=doc.content.length.toLocaleString("pt-BR")+" caracteres";
    state.textContent=doc.content?(["python","java","typescript","json"].includes(doc.kind)?"Código-fonte · prévia não executável neste navegador":"Documento de trabalho"):"O Canvas está vazio.";
    updateHistory();updatePreview();
  }
  function open(){
    opened=true;el.hidden=false;document.body.classList.add("prime-canvas-open");
    $("canvas-toggle").setAttribute("aria-expanded","true");sync();
  }
  function close(){
    opened=false;el.hidden=true;document.body.classList.remove("prime-canvas-open");
    $("canvas-toggle").setAttribute("aria-expanded","false");
  }
  function setDocument(content,{kind:nextKind="document",title:nextTitle}={}){
    if(doc.content&&doc.content!==content)snapshot();
    doc.content=clean(content);
    doc.kind=TYPES.has(nextKind)?nextKind:"document";
    doc.title=String(nextTitle||doc.title||"Documento sem título").slice(0,100);
    persist();open();
  }
  function selectChat(nextId){if(revisionTimer)clearTimeout(revisionTimer);if(id)remember(id,doc);id=nextId||null;doc=restore(id);if(opened)sync();}
  $("canvas-toggle").addEventListener("click",()=>opened?close():open());
  $("canvas-close").addEventListener("click",close);
  title.addEventListener("change",()=>{doc.title=title.value.slice(0,100);persist();});
  kind.addEventListener("change",()=>{snapshot();doc.kind=kind.value;persist();updatePreview();});
  editor.addEventListener("input",()=>{
    doc.content=clean(editor.value);
    $("canvas-length").textContent=doc.content.length.toLocaleString("pt-BR")+" caracteres";
    status.textContent="Editando...";
    if(revisionTimer)clearTimeout(revisionTimer);
    revisionTimer=setTimeout(()=>{persist();updatePreview();},450);
  });
  $("canvas-preview-tab").addEventListener("click",()=>{
    $("canvas-editor-tab").setAttribute("aria-selected","false");
    $("canvas-preview-tab").setAttribute("aria-selected","true");
    editor.hidden=true;preview.hidden=false;updatePreview();
  });
  $("canvas-editor-tab").addEventListener("click",()=>{
    $("canvas-editor-tab").setAttribute("aria-selected","true");
    $("canvas-preview-tab").setAttribute("aria-selected","false");
    editor.hidden=false;preview.hidden=true;
  });
  $("canvas-save-version").addEventListener("click",()=>{snapshot();status.textContent="Versão salva";});
  $("canvas-version").addEventListener("change",e=>{
    const i=Number(e.target.value);
    if(e.target.value===""||!doc.versions[i])return;
    if(!confirm("Restaurar esta versão? O conteúdo atual será salvo antes."))return;
    const content=doc.versions[i].content;snapshot();doc.content=content;persist();sync();
  });
  $("canvas-copy").addEventListener("click",()=>{
    navigator.clipboard?.writeText(doc.content).then(()=>{status.textContent="Copiado";}).catch(()=>{status.textContent="Não foi possível copiar";});
  });
  $("canvas-download").addEventListener("click",()=>{
    const ext={document:"md",html:"html",css:"css",javascript:"js",typescript:"ts",python:"py",java:"java",json:"json",text:"txt"}[doc.kind]||"txt";
    const filename=(doc.title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\w-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,65)||"ultron-prime")+'.'+ext;
    download(filename,doc.content,doc.kind==="json"?"application/json;charset=utf-8":"text/plain;charset=utf-8");
  });
  $("canvas-ask-ai").addEventListener("click",()=>{
    const selection=editor.value.slice(editor.selectionStart,editor.selectionEnd).trim();
    const excerpt=selection||doc.content.slice(0,7000);
    onAskAI?.({title:doc.title,kind:doc.kind,content:excerpt,selection:Boolean(selection)});
  });
  $("canvas-new").addEventListener("click",()=>{
    if(doc.content&&!confirm("Criar um Canvas vazio? A versão atual será preservada no histórico."))return;
    snapshot();doc.content="";doc.kind="document";doc.title="Documento sem título";persist();sync();
  });
  // Default to showing the preview, not running the code in the parent page.
  preview.hidden=true;
  return {open,close,isOpen:()=>opened,selectChat,setDocument};
}
export {safePreviewDoc,typeOf};
