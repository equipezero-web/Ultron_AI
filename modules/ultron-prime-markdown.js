// Safe, dependency-free Markdown presentation for conversational answers.
// Untrusted model output is never assigned to the host document as HTML.
function node(tag,text,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=String(text);
  return el;
}
function allowedUrl(raw){
  try{
    const u=new URL(raw);
    return ["https:","http:"].includes(u.protocol)?u.href:null;
  }catch{return null;}
}
export function renderInline(target,source){
  const text=String(source||"");
  const pattern=/(\[([^\]\n]{1,130})\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|`([^`\n]+)`|\*([^*\n]+)\*)/g;
  let offset=0,match;
  while((match=pattern.exec(text))){
    if(match.index>offset)target.append(document.createTextNode(text.slice(offset,match.index)));
    if(match[2]){
      const uri=allowedUrl(match[3]);
      if(uri){
        const anchor=node("a",match[2]);anchor.href=uri;anchor.target="_blank";anchor.rel="noopener noreferrer nofollow";
        target.append(anchor);
      }else target.append(document.createTextNode(match[0]));
    }else if(match[4])target.append(node("strong",match[4]));
    else if(match[5])target.append(node("code",match[5]));
    else if(match[6])target.append(node("em",match[6]));
    offset=pattern.lastIndex;
  }
  if(offset<text.length)target.append(document.createTextNode(text.slice(offset)));
}
export function renderMarkdown(parent,raw,{onCode}={}){
  const lines=String(raw||"").replace(/\r\n/g,"\n").split("\n");
  let i=0;
  while(i<lines.length){
    const line=lines[i],trim=line.trim();
    if(!trim){i++;continue;}
    const fence=trim.match(/^```([\w.+-]*)\s*$/);
    if(fence){
      const lang=fence[1].slice(0,24),code=[];
      i++;
      while(i<lines.length&&!/^\s*```\s*$/.test(lines[i]))code.push(lines[i++]);
      if(i<lines.length)i++;
      const panel=node("div",null,"prime-code-block");
      const bar=node("div",null,"prime-code-header");
      bar.append(node("span",lang||"código"));
      if(onCode){
        const button=node("button","Abrir no Canvas");button.type="button";
        button.addEventListener("click",()=>onCode(code.join("\n"),lang));
        bar.append(button);
      }
      panel.append(bar);
      const pre=node("pre"),inner=node("code",code.join("\n"));pre.append(inner);panel.append(pre);
      parent.append(panel);continue;
    }
    const heading=trim.match(/^(#{1,4})\s+(.+)$/);
    if(heading){
      const h=node("h"+Math.min(heading[1].length+1,5));renderInline(h,heading[2]);parent.append(h);i++;continue;
    }
    if(/^\s*([-*_])\1\1(?:\1)*\s*$/.test(line)){parent.append(node("hr"));i++;continue;}
    if(/^\s*>\s?/.test(line)){
      const quote=[];while(i<lines.length&&/^\s*>\s?/.test(lines[i]))quote.push(lines[i++].replace(/^\s*>\s?/,""));
      const b=node("blockquote");renderInline(b,quote.join(" "));parent.append(b);continue;
    }
    const bullet=trim.match(/^([-*+] |\d+\. )(.+)$/);
    if(bullet){
      const ordered=/^\d/.test(bullet[1]),list=node(ordered?"ol":"ul");
      while(i<lines.length){
        const item=lines[i].trim().match(/^([-*+] |\d+\. )(.+)$/);
        if(!item||(/^\d/.test(item[1])!==ordered))break;
        const li=node("li");renderInline(li,item[2]);list.append(li);i++;
      }
      parent.append(list);continue;
    }
    const paragraph=[];
    while(i<lines.length&&lines[i].trim()&&!/^\s*(?:```|#{1,4}\s|>\s?|[-*+] |\d+\. )/.test(lines[i])){
      paragraph.push(lines[i++].trim());
    }
    if(!paragraph.length){paragraph.push(lines[i++]);}
    const p=node("p");renderInline(p,paragraph.join(" "));parent.append(p);
  }
}
