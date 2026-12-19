"use strict";
const xml=s=>esc(String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,''));
function download(data,suffix,type,stem=work.name){
 const name=stem.replace(/[^\p{L}\d_ -]/gu,'').trim().slice(0,84)+suffix;
 window.ducturaExerciseFiles.downloadBlob(data instanceof Blob?data:new Blob([data],{type}),name);
}
function printable(){
 const root=htmlNode(clipboardHTML(work.html));
 for(const el of $$('h2,h3,h4',root)){
  if(el.dataset.num)el.prepend(document.createTextNode(el.dataset.num+' '));
  if(el.dataset.outline==='toc'){
   let toc=document.createElement('div');toc.dataset.generated='toc';
   for(const h of displayHeads.filter(a=>a.key!=='toc')){let p=document.createElement('p');p.textContent=(h.num+' '+h.name).trim();toc.append(p)}el.after(toc)
  }
 }
 const inst=school(profile()).n;
 const title=`<h1>${esc(work.name)}</h1><p>${esc(work.author)} · ${esc(types[work.kind])}</p>`;
 root.insertAdjacentHTML('afterbegin',work.fields.cover?`<p>${esc(inst)}</p>${title}<p>Mentor · ${esc(work.mentor)}</p><p>${esc(work.fields.place||'')}</p><p data-page="1"></p>`:title);
 return root
}
// The exercise stores JPEG bytes in its tab only. Restore canvas pixels after
// loading a saved draft, undoing or preparing the separate print document.
async function drawExerciseImages(root){
 await Promise.all($$('canvas[data-jpeg]',root).map(async canvas=>{
  try{
   const bytes=Uint8Array.from(atob(canvas.dataset.jpeg),ch=>ch.charCodeAt(0));
   const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
   try{canvas.getContext('2d').drawImage(bitmap,0,0)}finally{bitmap.close()}
  }catch{toast('Nije moguće prikazati sliku u oglednom radu.')}
 }));
}
async function pagePrint(){
 const target=$('#printRoot'),f=form(),root=printable();
 target.replaceChildren(...root.childNodes);await drawExerciseImages(target);const notes=$$('[data-foot]',target);
 if(notes.length)target.insertAdjacentHTML('beforeend','<h3>Bilješke</h3>'+notes.map((n,i)=>'<p>'+(i+1)+'. '+esc(n.dataset.foot)+'</p>').join(''));
 Object.assign(target.style,{fontFamily:f.font,fontSize:f.size+'pt',lineHeight:f.spacing,textAlign:f.justify?'justify':'left'});
 const pageSheet=new CSSStyleSheet();
 const centimeters=values=>values.map(n=>Number(n)+'cm').join(' ');
 pageSheet.replaceSync('@media print{@page{size:'+centimeters(f.paper)+';margin:'+centimeters(f.margins)+'}}');
 document.adoptedStyleSheets=[...document.adoptedStyleSheets,pageSheet];
 closeModal(false);
 const cleanup=()=>{document.adoptedStyleSheets=document.adoptedStyleSheets.filter(sheet=>sheet!==pageSheet)};
 window.addEventListener('afterprint',cleanup,{once:true});
 try{print()}catch(error){cleanup();throw error}
}
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',D='http://schemas.openxmlformats.org/drawingml/2006/',HEADER='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function buildOffice(root,f){
 const z=[],ns=`xmlns:w="${W}" xmlns:r="${R}" xmlns:a="${D}main" xmlns:wp="${D}wordprocessingDrawing" xmlns:pic="${D}picture"`;
 function part(name,content,options){
  const data=options?.base64?Uint8Array.from(atob(content),ch=>ch.charCodeAt(0)):new TextEncoder().encode(content);
  z.push({name,data});
 }
 const links=[],images=[],notes=[],cm=n=>Math.round(Number(n)*1440/2.54),[t,r,b,l]=f.margins.map(cm);
 function rel(type,path,ext=false){links.push(`<Relationship Id="rId${links.length+1}" Type="${R}/${type}" Target="${xml(path)}"${ext?' TargetMode="External"':''}/>`);return 'rId'+links.length}
 const footer=rel('footer','footer1.xml');rel('styles','styles.xml');
 const rels=rows=>HEADER+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rows.join('')+'</Relationships>';
 const paragraph=(str,level=0,align='',before='')=>`<w:p><w:pPr>${level?'<w:pStyle w:val="Heading'+level+'"/><w:keepNext/>':''}${before}<w:spacing w:after="140" w:line="${Math.round(240*f.spacing)}" w:lineRule="auto"/><w:jc w:val="${align|| (level?'left':f.justify?'both':'left')}"/></w:pPr>${str}</w:p>`;
 const textRun=(s,pr='')=>`<w:r><w:rPr>${pr}</w:rPr><w:t xml:space="preserve">${xml(s).replace(/\n/g,'</w:t><w:br/><w:t xml:space="preserve">')}</w:t></w:r>`;
 function imageRun(n){
  const alt=n.getAttribute('aria-label')||'Slika';
  if(!n.dataset.jpeg)return textRun(alt);
  let i=images.length+1,path='media/slika'+i+'.jpeg',id=rel('image',path);images.push(path);part('word/'+path,n.dataset.jpeg,{base64:true});
  const w=n.naturalWidth||+n.getAttribute('width')||640,h=n.naturalHeight||+n.getAttribute('height')||420;
  const ratio=Math.min(9525,(cm(f.paper[0])-r-l)*635/w,(cm(f.paper[1])-t-b-1000)*635/h);
  const size=`cx="${Math.round(w*ratio)}" cy="${Math.round(h*ratio)}"`;
  return `<w:r><w:drawing><wp:inline><wp:extent ${size}/><wp:docPr id="${i}" name="Slika ${i}" descr="${xml(alt)}"/><a:graphic><a:graphicData uri="${D}picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${i}" name="Slika ${i}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
 }
 function run(n,pr=''){
  if(n.nodeType===3)return textRun(n.textContent,pr);
  if(n.nodeType!==1)return '';
  if(n.hasAttribute('data-foot')){notes.push(n.dataset.foot);return `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="${notes.length}"/></w:r>`}
  if(n.tagName==='CANVAS')return imageRun(n);
  if(n.tagName==='BR')return '<w:r><w:br/></w:r>';
  pr+=({B:'<w:b/>',STRONG:'<w:b/>',EM:'<w:i/>',I:'<w:i/>',U:'<w:u w:val="single"/>',STRIKE:'<w:strike/>',S:'<w:strike/>',SUP:'<w:vertAlign w:val="superscript"/>',SUB:'<w:vertAlign w:val="subscript"/>',MARK:'<w:highlight w:val="yellow"/>',PRE:'<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>',BLOCKQUOTE:'<w:i/>'})[n.tagName]||'';
  if(n.style?.backgroundColor)pr+='<w:highlight w:val="yellow"/>';
  let inside=[...n.childNodes].map(x=>run(x,pr)).join('');
  if(n.tagName==='A'&&safeURL(n.getAttribute('href')))return `<w:hyperlink r:id="${rel('hyperlink',n.href,true)}">${inside}</w:hyperlink>`;
  return inside
 }
 function block(n){
  if(n.dataset?.page)return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  if(n.dataset?.generated==='toc')return [...n.children].map(block).join('');
  if(n.tagName==='FIGURE')return [...n.children].map(c=>paragraph(run(c),0,'center')).join('');
  if(n.tagName==='TABLE'){
   const cols=n.rows[0]?.cells.length||1;
   let t='<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="5" w:color="888888"/>').join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+('<w:gridCol w:w="'+Math.round((cm(f.paper[0])-r-l)/cols)+'"/>').repeat(cols)+'</w:tblGrid>';
   return (n.caption?paragraph(run(n.caption)):'')+t+[...n.rows].map(tr=>'<w:tr>'+[...tr.cells].map(td=>'<w:tc>'+paragraph(run(td,td.tagName==='TH'?'<w:b/>':''))+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'
  }
  if(['OL','UL'].includes(n.tagName))return [...n.children].map((c,i)=>paragraph(textRun(n.tagName==='OL'?(i+1)+'. ':'• ')+run(c))).join('');
  const lev=({H1:1,H2:2,H3:3,H4:4})[n.tagName]||0;
  let align=({left:'left',center:'center',right:'right',justify:'both'})[n.style?.textAlign]||'';
  return paragraph(run(n),lev,align,n.tagName==='BLOCKQUOTE'?'<w:ind w:left="540" w:right="540"/>':'')
 }
 const body=[...root.childNodes].map(block).join('');
 part('word/document.xml',HEADER+`<w:document ${ns}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="${footer}"/><w:pgSz w:w="${cm(f.paper[0])}" w:h="${cm(f.paper[1])}"/><w:pgMar ${["top","right","bottom","left"].map((edge,index)=>`w:${edge}="${[t,r,b,l][index]}"`).join(" ")} w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`);
 part('word/styles.xml',HEADER+`<w:styles ${ns}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="${xml(f.font)}" w:hAnsi="${xml(f.font)}"/><w:sz w:val="${Math.round(f.size*2)}"/><w:lang w:val="hr-HR"/></w:rPr></w:style>${[1,2,3,4].map(i=>`<w:style w:type="paragraph" w:styleId="Heading${i}"><w:name w:val="heading ${i}"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="${i-1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${Math.round(f.size*2)+(5-i)*3}"/></w:rPr></w:style>`).join('')}</w:styles>`);
 part('word/footer1.xml',HEADER+`<w:ftr ${ns}>${paragraph('<w:fldSimple w:instr="PAGE"/>',0,'center')}</w:ftr>`);
 if(notes.length){
  rel('footnotes','footnotes.xml');
  part('word/footnotes.xml',HEADER+`<w:footnotes ${ns}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>${notes.map((s,i)=>`<w:footnote w:id="${i+1}">${paragraph('<w:r><w:footnoteRef/></w:r>'+textRun(' '+s))}</w:footnote>`).join('')}</w:footnotes>`)
 }
 part('word/_rels/document.xml.rels',rels(links));part('_rels/.rels',rels([`<Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/>`]));
 const parts={document:'document.main',styles:'styles',footer1:'footer',...(notes.length?{footnotes:'footnotes'}:{})};
 part('[Content_Types].xml',HEADER+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>'+Object.entries(parts).map(([k,v])=>`<Override PartName="/word/${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${v}+xml"/>`).join('')+'</Types>');
 return z
}
async function exportDoc(){
 try{const bytes=await window.ducturaExerciseFiles.writeZip(buildOffice(printable(),form()));const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});download(blob,'.docx');closeModal(false);toast('Word dokument pripremljen za preuzimanje.')}catch{warn('Izvoz nije uspio. Pokušaj spremiti tekst rada.')}
}
async function fileText(file){
 if(file.size>5e6)throw Error('Za primjer odaberi datoteku do 5 MB.');
 if(!/\.docx$/i.test(file.name))return file.text();
 const entries=await window.ducturaExerciseFiles.readZip(new Uint8Array(await file.arrayBuffer()),{maxTotalDecompressed:24000000});
 const entry=entries.find(item=>item.name==='word/document.xml');
 if(!entry||entry.data.length>5e6)throw Error('Nedostupan ili prevelik sadržaj dokumenta.');
 const data=new TextDecoder().decode(entry.data);if(/<!DOCTYPE/i.test(data))throw Error('Nepodržani XML.');
 const d=new DOMParser().parseFromString(data,'application/xml');
 return [...d.getElementsByTagNameNS(W,'p')].map(p=>[...p.getElementsByTagNameNS(W,'t')].map(n=>n.textContent).join('')).join('\n')
}
