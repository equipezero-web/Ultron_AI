import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {safePreviewDoc} from "../modules/ultron-prime-canvas.js";
import {renderMarkdown} from "../modules/ultron-prime-markdown.js";
import {PRIME_SYSTEM_ADDITION,jarvisResponseTokenBudget} from "../backend/providers.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("prime.html"),js=read("modules/ultron-prime.js");
const canvas=read("modules/ultron-prime-canvas.js");
const css=read("modules/ultron-prime.css");
const markdown=read("modules/ultron-prime-markdown.js");

for(const id of ["canvas-toggle","prime-canvas","canvas-title","canvas-type","canvas-editor","canvas-preview","canvas-save-version","canvas-version","canvas-ask-ai","canvas-download","canvas-copy"]){
  assert.match(html,new RegExp('id="'+id+'"'));
}
assert.match(js,/createPrimeCanvas\(/);
assert.match(js,/renderMarkdown\(/);
assert.match(js,/canvas\?\.setDocument/);
assert.match(js,/canvas\?\.selectChat/);
assert.match(js,/function render\(\{focusLatestAssistant=false\}=\{\}\)/);
assert.match(js,/render\(\{focusLatestAssistant:true\}\)/);
assert.doesNotMatch(js,/scrollTop=\$\(["']conversation-scroll["']\)\.scrollHeight/);
assert.match(css,/\.message-bubble table/);
assert.match(css,/\.message-bubble h1/);
assert.match(canvas,/INSERT|persist|remember\(/);
assert.match(canvas,/versions\.slice\(-12\)/);
assert.match(canvas,/Blob\(/);
assert.match(canvas,/sandbox","allow-scripts"/);
assert.match(canvas,/connect-src 'none'/);
assert.match(canvas,/form-action 'none'/);
assert.match(css,/prime-canvas-open/);
assert.match(css,/max-width:840px/);
assert.match(PRIME_SYSTEM_ADDITION,/Distinga fatos observados/);
assert.match(PRIME_SYSTEM_ADDITION,/títulos curtos Markdown/);
assert.match(PRIME_SYSTEM_ADDITION,/Não fabrique|em vez de inventar/);
assert.ok(jarvisResponseTokenBudget("Revise o conteúdo do Canvas e desenvolva o código",{primeMode:true})>=2000);

const fakeNode=tag=>({
  tag,textContent:"",children:[],attrs:{},
  append(...children){this.children.push(...children);},
  set href(value){this.attrs.href=value;},
  set target(value){this.attrs.target=value;},
  set rel(value){this.attrs.rel=value;},
  addEventListener(){},
});
const previousDocument=globalThis.document;
globalThis.document={createElement:fakeNode,createTextNode:text=>({tag:"#text",textContent:text})};
try{
  const root=fakeNode("div");
  renderMarkdown(root,"## Título\n\nResumo **forte** e [fonte](https://example.com/artigo).\n\n- item A\n- item B\n\n```js\nconsole.log(1)\n```");
  assert.ok(root.children.some(x=>x.tag==="h3"));
  assert.ok(root.children.some(x=>x.tag==="ul"));
  const descend=entry=>[entry,...(entry.children||[]).flatMap(descend)];
  assert.ok(descend(root).some(x=>x.attrs?.href==="https://example.com/artigo"));
  assert.ok(root.children.some(x=>x.tag==="div"));
  const unsafe=fakeNode("div");
  renderMarkdown(unsafe,"<script>alert(1)</script>");
  assert.equal(unsafe.children[0].children[0].textContent,"<script>alert(1)</script>");
  assert.doesNotMatch(markdown,/\.innerHTML\s*=/);
}finally{globalThis.document=previousDocument;}
const preview=safePreviewDoc("<h1>Olá</h1>","html");
assert.match(preview,/Content-Security-Policy/);
assert.match(preview,/connect-src 'none'/);
assert.match(preview,/<h1>Olá<\/h1>/);
assert.doesNotMatch(js,/\.innerHTML\s*=/);
console.log("ULTRON PRIME CANVAS PASS: safe Markdown, editable Canvas, isolated preview, revision controls and accuracy policy");
