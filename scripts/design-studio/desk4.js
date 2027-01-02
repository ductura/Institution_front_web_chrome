import {readWork,writeWork} from './history4.js';
export function desk({host,mode,modes,show,travel,timeline,cursor,paths,visit,rolesFor,label,names,defs,download,payload,impact,revision,notify,values,preview,reset}){
 const root=document.createElement('section');root.className='desk4';host.append(root);
 function add(tag,text='',p=root){const e=document.createElement(tag);e.textContent=text;p.append(e);return e}
 function button(text,run,p){const b=add('button',text,p);b.onclick=run;return b}
 const title=(i,v)=>v==null?'Zadano':defs[i]?.[2].find(x=>x[0]===v)?.[1]||v;
 const state=readWork(),route=document.getElementById('route').value,role=document.getElementById('role').value;
 const bar=()=>add('div');
 if(mode==='desk'){
  const move=n=>{if(travel(n))show('desk');else notify('Povijest nije spremljena.')};
  add('h3','Povijest odabira · '+cursor+' / '+(timeline.length-1));
  add('p','Alt + W · radni prostor. Alt + Z · poništi. Alt + Shift + Z · ponovi.');
  const controls=bar();
  button('↶ Poništi',()=>move(cursor-1),controls).disabled=!cursor;
  button('↷ Ponovi',()=>move(cursor+1),controls).disabled=cursor===timeline.length-1;
  const detail=add('details');add('summary','Sve odluke i povratak na verziju',detail);
  for(let n=timeline.length-1;n>=0;n--){
   const item=timeline[n],row=add('div','',detail);
   button((cursor===n?'✓ ':'')+(n?'v'+n+' · '+new Date(item.time).toLocaleString('hr-HR'):'Početno stanje'),()=>move(n),row).disabled=n===cursor;
   if(n){
    const changes=add('details','',detail);add('summary',label(item.path)+' · '+item.changes.length+' promjena',changes);
    for(const [device,i,a,b] of item.changes)add('p',['Obje teme','Svijetla','Tamna'][Math.floor(device/4)]+' · '+['Svi','Računalo','Tablet','Mobitel'][device%4]+' · '+names[i]+' · '+title(i,a)+' → '+title(i,b),changes);
   }
  }
  add('h3','Omiljeni alati');add('p','Označeni alati pojavljuju se prvi u izborniku.');
  const fav=new Set(state.favs||[]),tools=bar();
  for(const [id,name] of modes){
   const b=button(name,()=>{if(fav.has(id))fav.delete(id);else fav.add(id);writeWork({favs:[...fav]});b.setAttribute('aria-pressed',fav.has(id))},tools);
   b.setAttribute('aria-pressed',fav.has(id));
  }
  add('h3','Status ekrana');
  const filter=add('input');filter.type='search';filter.placeholder='Pronađi ekran…';filter.setAttribute('aria-label','Pronađi ekran');
  const select=add('select');select.setAttribute('aria-label','Filtriraj po statusu');
  const statuses=['Nedovršeno','Pregledano','Odobreno'];
  for(const t of ['Nedavni','Svi ekrani',...statuses])select.add(new Option(t));
  const list=add('section');
  function render(){
   const status=readWork().statuses||{},q=filter.value.toLocaleLowerCase('hr');
   list.replaceChildren();
   const recent=[{path:route,role},...(state.recent||[])];
   const all=select.selectedIndex===0?recent:paths.map(path=>({path,role:rolesFor(path).includes(role)?role:rolesFor(path)[0]}));
   const seen=new Set();
   for(const item of all){
    const key=item.role+'|'+item.path;
    if(seen.has(key)||!paths.includes(item.path)||!label(item.path).toLocaleLowerCase('hr').includes(q))continue;
    seen.add(key);
    if(select.selectedIndex>1&&select.selectedIndex-2!==(status[key]||0))continue;
    const line=add('div','',list);
    const open=button(label(item.path),()=>visit(item.path,item.role),line);
    open.title=item.path;
    add('small',[...document.getElementById('role').options].find(o=>o.value===item.role)?.text||item.role,open);
    const pick=add('select','',line);pick.setAttribute('aria-label','Status · '+label(item.path));
    for(const t of statuses)pick.add(new Option(t));
    pick.selectedIndex=status[key]||0;
    pick.onchange=()=>{status[key]=pick.selectedIndex;writeWork({statuses:status});render()};
   }
   if(!list.children.length)add('p','Nema rezultata.',list);
  }
  filter.oninput=()=>{if(!select.selectedIndex)select.selectedIndex=1;render()};select.onchange=render;render();
  return ()=>root.remove();
 }
 const data=payload(),out={format:'ductura.design.4',revision,rows:timeline[cursor].rows.slice(0,4),decisions:data.decisions};
 add('h3',data.count+' potvrđenih odabira');
 add('p','Dizajnerski PR prema design/live. Osobne postavke ostaju sačuvane. Paket sadrži samo odabire i reviziju.');
 const controls=bar();
 let shown=false;
 const test=button('Isprobaj zajedno',()=>{if(shown)reset();else preview(values(+document.getElementById('device').value));shown=!shown;test.textContent=shown?'Vrati prikaz':'Isprobaj zajedno'},controls);
 button('Preuzmi paket',()=>download('ductura-design.json',out),controls).disabled=test.disabled=!data.count;
 const prompt='Otvori zaseban dizajnerski nacrt PR-a prema design/live u ductura/Institution_front_web_chrome s ovim paketom. Pokreni provjere, priloži vizualne razlike i ne spajaj.\n'+JSON.stringify(out);
 button('Kopiraj za PR',async()=>{try{await navigator.clipboard.writeText(prompt);notify('Zalijepi poruku u razgovor za izradu PR-a.')}catch{const t=add('textarea');t.value=prompt;t.select()}},controls).disabled=!data.count;
 const help=add('details');add('summary','Izrada nacrta putem GitHub CLI-ja',help);
 add('p','U lokalnoj kopiji design/live uz prijavljen GitHub CLI pokreni naredbu s preuzetim paketom. Otvara novu granu i nacrt PR-a. Za povratak upotrijebi --revert uz isti paket nakon spajanja.',help);
 add('code','node scripts/design-studio/design-pr.mjs ductura-design.json --draft',help);
 const routes=add('details');add('summary','Obuhvat · '+paths.length+' mogućih ekrana',routes);
 add('p','Opseg pravila obuhvaća sve uloge. Provjeri primjenjivost po ekranu u Autopilotu.',routes);
 for(const p of paths)button(label(p),()=>visit(p),routes);
 for(const entry of data.decisions){
  const details=add('details');add('summary',entry.device+' · '+({light:'Svijetla',dark:'Tamna',both:'Obje teme'}[entry.theme]||'Obje teme')+' · '+entry.name+' · '+entry.previous+' → '+entry.label,details);
  details.ontoggle=()=>{if(details.open&&!details.querySelector('p'))add('p',impact(entry.id,'global'),details)};
 }
 return ()=>{if(shown)reset();root.remove()};
}
