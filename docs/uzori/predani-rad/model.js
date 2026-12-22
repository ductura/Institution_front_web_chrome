"use strict";
const FolioModel=(()=>{
const types={personal:'Privatna bilješka',question:'Pitanje za obranu',feedback:'Osvrt uz tekst'};
const clean=s=>String(s??'').trim();
const make=()=>({read:[],notes:[],body:'',published:null,place:0,bookmarks:[],edited:0});
const words=v=>blocks.flatMap(b=>content(b.id,v).match(/\S+/gu)||[]).length;
const changed=(a,b)=>blocks.filter(z=>content(z.id,a)!==content(z.id,b));
const quoted=(id,v,start,end)=>{
 const t=content(id,v);if(!t||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>t.length||start>=end||!t.slice(start,end).trim())return null;
 return {block:id,version:v,start,end,quote:t.slice(start,end)}
};
function publicPreview(d,v){
 return {version:v,body:clean(d.body),items:d.notes.filter(n=>n.version===v&&(n.type==='question'||n.type==='feedback')&&validAnchor(n)&&clean(n.text)).map(n=>({block:n.block,quote:n.quote,type:n.type,text:clean(n.text)}))};
}
function complete(d,v,now){
 const packet=publicPreview(d,v);if(!packet.body&&!packet.items.length)return false;
 d.published={...packet,at:now};return true;
}
function different(d,v){
 if(!d.published)return true;
 const {at,...rest}=d.published;
 return JSON.stringify(rest)!==JSON.stringify(publicPreview(d,v))
}
function timeOf(v){return v===3?'11. prosinca 2026. u 14:32':v<3?dates[v-1]+' 2026.':String(dates[v-1]||'')}
function escaped(s){return esc(s).replace(/\n/g,'<br>')}
function extract(v,kind,share){
 const label=kind==='text'?'Predani rad':kind==='proof'?'Potvrda predaje':'Završni osvrt';
 let data='';
 if(kind==='text')data=chapters.map((c,i)=>'<section><h2>'+(i<6?(i+1)+'. ':'')+esc(c.title)+'</h2>'+c.blocks.filter(([id])=>content(id,v)).map(([id])=>'<p>'+escaped(content(id,v))+'</p>').join('')+'</section>').join('');
 if(kind==='proof')data='<p>Oznaka predaje · FPZG-2026-011-V'+v+'</p><p>'+esc(timeOf(v))+'</p><p>Verzija '+v+' · '+words(v)+' riječi · '+chapters.length+' poglavlja</p><p>Potvrda se odnosi na predanu verziju prikazanu u prototipu. Ovaj primjer nema službenu valjanost.</p>';
 if(kind==='review'&&share?.version===v)data='<p>'+escaped(share.body)+'</p>'+share.items.map(row=>'<section><h2>'+esc(types[row.type])+' · '+esc(chapterName(row.block))+'</h2><blockquote>'+escaped(row.quote)+'</blockquote><p>'+escaped(row.text)+'</p></section>').join('');
 return '<!doctype html><html lang="hr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+label+' · Ductura</title><style>body{max-width:720px;margin:6vw auto;padding:0 6vw;color:#2a2825;line-height:1.55;font:18px/1.57 Georgia,serif;overflow-wrap:anywhere}h1{font-size:2em;line-height:1.1}h2{font-size:1.4em;margin:1.6em 0 .4em;break-after:avoid}small{font:14px/1.5 system-ui;color:#625339}hr{border:0;border-bottom:1px solid #d5c6a9;margin:2em auto}blockquote{border-left:3px solid #c9955b;padding:.5em 1em;margin:1em 0;color:#624a32}p{orphans:3;widows:3}</style></head><body><small>DUCTURA &nbsp; / &nbsp; OGLEDNI PRIMJER &nbsp; / &nbsp; '+label+'</small><h1>'+esc(title)+'</h1><p>'+esc(student)+' · Fakultet političkih znanosti<br>Diplomski rad · V'+v+'</p><hr>'+data+'<hr><small>Ogledni podaci · '+esc(timeOf(v))+'</small></body></html>'
}
return {types,make,words,changed,quoted,publicPreview,complete,different,timeOf,escaped,extract};
})();
