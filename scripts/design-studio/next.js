// Phase 2.1. The accepted version never mounts this module's controls.
export const styles = [
 ['Moji zadaci', [0,0,0,0,0]],
 ['Mirni fokus', [1,1,1,1,1]],
 ['Akademski', [2,2,0,2,2]],
 ['Radni pregled', [3,3,2,3,3]],
 ['Prozračno', [4,4,0,2,2]]
];
const fields=[
 ['Boja',['Ductura · plava','Tirkizna','Ljubičasta','Jantarna','Koraljna']],
 ['Font',['Ductura','Geist','Literata','IBM Plex Sans','Manrope']],
 ['Ikone',['Dvobojne','Jednobojne','U boji naglaska']],
 ['Razmak',['Zadani','4 px','10 px','0 px','2 px','6 px','8 px','12 px','16 px']],
 ['Gustoća',['Zadana','Ugodno · 56 px','Prozračno · 68 px','Zbijeno · 44 px','Kompaktno · 48 px','Srednje · 52 px','Opušteno · 60 px','Široko · 64 px','Vrlo prozračno · 76 px']]
];
const keys=['dsColor','dsFont','dsIcon','dsGap','dsDensity'];
const equal=(a,b)=>a.every((v,i)=>v===b[i]);
export function mountNext(d){
 const root=d.documentElement;
 const quick=document.getElementById('styles21');
 const storageKey='ductura.design.2.1.'+root.dataset.previewProfileRole;
 const encoded=document.documentElement.dataset.appearanceDefaults;
 const policy=encoded?JSON.parse(decodeURIComponent(encoded)):null;
 const defaults=policy?['color','font','icons','gap','density'].map((key,i)=>{
  const index=fields[i][1].indexOf(policy[key]);
  return index<0?0:index;
 }):styles[0][1];
 let values=defaults.slice(), custom=null, saved=true;
 const valid=v=>Array.isArray(v)&&v.length===fields.length&&v.every((x,i)=>Number.isInteger(x)&&x>=0&&x<fields[i][1].length);
 try{
  const v=JSON.parse(localStorage.getItem(storageKey));
  if(valid(v?.current))values=v.current;
  if(valid(v?.custom))custom=v.custom;
 }catch{saved=false}
 const el=(tag,txt,cls)=>{
  const node=d.createElement(tag);if(txt)node.textContent=txt;if(cls)node.className=cls;
  return node;
 };
 const panel=el('div',null,'ds21');
 const title=el('div','Prilagodi izgled','ds21title');
 const current=el('span');title.append(current);
 const list=el('div',null,'ds21list');
 const controls=fields.map(([name,items],i)=>{
  const row=el('label',name), select=el('select');
  select.setAttribute('aria-label',name);
  const order=i===4?[0,3,4,5,1,6,7,2,8]:i===3?[0,3,4,1,5,6,2,7,8]:items.map((_,n)=>n);
  order.forEach(n=>{const item=items[n];const opt=el('option',item);opt.value=n;select.append(opt)});
  select.onchange=()=>{values[i]=Number(select.value);custom=values.slice();update(true)};
  row.append(select);list.append(row);return select;
 });
 const note=el('small');note.setAttribute('role','status');
 const reset=el('button','Vrati zadani izgled');reset.type='button';
 reset.onclick=()=>choose(0);
 const samples=el('div',null,'ds21presets');
 const buttons=styles.map(([name],i)=>{
  const b=el('button',name);b.type='button';b.dataset.preset=i;
  b.onclick=()=>choose(i);samples.append(b);return b;
 });
 const own=el('button','Moja kombinacija');own.type='button';own.onclick=()=>choose(-1);samples.append(own);
 const ideas=el('details'),caption=el('summary','Gotove kombinacije');
 ideas.append(caption,samples);
 panel.append(title,list,ideas,reset,note);
 const box=document.getElementById('adjust21');
 const copies=controls.map((s,i)=>{
  const row=s.parentElement.cloneNode(true),copy=row.querySelector('select');
  box.append(row);
  copy.onchange=()=>{s.value=copy.value;s.onchange()};
  return copy;
 });
 const restore=reset.cloneNode(true);restore.onclick=reset.onclick;box.append(restore);
 function choose(index){
  values=(index===-1?custom:index===0?defaults:styles[index][1]).slice();
  update(true);
 }
 function update(write){
  if(write){
   try{localStorage.setItem(storageKey,JSON.stringify({current:values,custom}));saved=true}catch{saved=false}
  }
  const active=styles.findIndex(([,v])=>equal(v,values));
  keys.forEach((key,i)=>{
   if(values[i])root.dataset[key]=String(values[i]);else delete root.dataset[key];
   copies[i].value=controls[i].value=String(values[i]);
  });
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active)));
  own.hidden=!custom;own.setAttribute('aria-pressed',String(active===-1));
  current.textContent=styles[active]?.[0]||'Moja kombinacija';
  note.textContent=saved?'Vrijedi u B za ovu ulogu u ovom pregledniku.':'Pohrana nije dostupna. Odabir vrijedi do osvježavanja.';
 }
 quick.hidden=false;
 update(false);
 function attach(){
  const target=d.querySelector('.appearancePanel .inner > .themes');
  if(!target||!target.getClientRects().length){
   if(panel.isConnected)panel.remove();
   return;
  }
  if(panel.previousElementSibling!==target)target.after(panel);
 }
 const observer=new MutationObserver(attach);
 observer.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-study-target']});
 attach();
 return ()=>{
  observer.disconnect();panel.remove();
  for(const key of keys)delete root.dataset[key];
  quick.hidden=true;box.parentElement.hidePopover();box.replaceChildren();
 };
}
