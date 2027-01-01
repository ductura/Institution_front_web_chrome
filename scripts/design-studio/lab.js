import {desk} from './desk4.js';
import {readWork,writeWork} from './history4.js';
import {finalists} from './finalists.js';
import {lens} from './lens.js';
import {gallery} from './gallery.js';
import {health} from './health.js';
import {autopilot} from './autopilot.js';
const symbols=[
 'M3 5h18v14H3zM12 2v20M6 12h3m6 0h3',
 'M4 3l16 8-7 2-2 7zM14 14l6 6',
 'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7M12 14v6m-4 1h8',
 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 'M2 12h5l3-8 4 16 3-8h5',
 'M13 17H2V4h18v5M7 20h5M9 17v3M16 11h6v10h-6z',
 'M6 2c0 11 12 9 12 20M18 2C18 13 6 11 6 22M7 5h10M7 19h10M9 9h6M9 15h6',
 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6'
];
symbols.push('M12 3l3 6 6 1-4.5 4 1 7-5.5-3-6 3 1-7-4-4 6-1z','M12 3v12m-5-7 5-5 5 5M4 13v7h16v-7','M3 4h18v16H3zM3 9h18M10 9v11');
const glyph=path=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
const modes=[
 ['compare','Usporedba','Klizač, razlike i povezani klikovi'],
 ['inspect','Elementi','Mjere, fokus i prijenos stila'],
 ['tournament','Turnir dizajna','Odaberi između dvije ili četiri varijante'],
 ['atlas','Atlas ekrana','Pretraži sve uloge i otvori ekran'],
 ['health','Kvaliteta','Čitljivost, odstupanja i interakcije'],
 ['stress','Test prikaza','Dimenzije, sadržaj, pokret i vid'],
 ['dna','DNA i Autopilot','Izvedi stil iz uzoraka i provjeri ekrane'],
 ['guardian','Design Guardian','Provjeri pravila za objavu'],
 ['finalists','Finalisti','Preporuke, zaključavanje i favoriti'],
 ['release','Pripremi PR','Utjecaj, paket i povratak'],
 ['desk','Radni prostor','Povijest, prečaci i status ekrana']
];
export function lab(api){
 const q=id=>document.getElementById(id);
 const entry=document.createElement('button');entry.id='labOpen';entry.textContent='Design Studio 4.0';
 q('toolHead41').after(entry);
 const panel=document.createElement('aside');panel.id='lab3';panel.hidden=true;
 panel.innerHTML='<div class="top3"><button aria-label="Svi alati">‹</button><strong>Design Studio 4.0</strong><button title="Premjesti" aria-label="Premjesti">⇄</button><button aria-label="Zatvori alate">×</button></div><div class="host3"></div><output role="status"></output>';
 document.body.append(panel);
 const [back,move,close]=panel.querySelectorAll('button'),title=panel.querySelector('strong'),host=panel.querySelector('.host3'),status=panel.querySelector('output');
 back.innerHTML=glyph('M15 5l-7 7 7 7');move.innerHTML=glyph('M3 8h18l-4-4M21 16H3l4 4');close.innerHTML=glyph('M6 6l12 12M18 6L6 18');
 const notify=t=>status.textContent=t;
 let cleanup,current;
 function clear(){
  cleanup?.();cleanup=null;host.replaceChildren();notify('');current=null;
 }
 function hide(){clear();panel.hidden=true}
 function show(mode){
  clear();current=mode;panel.hidden=false;back.hidden=!mode;move.hidden=!['inspect','compare','stress','health','dna','guardian'].includes(mode);
  panel.classList.toggle('large3',['tournament','atlas','finalists'].includes(mode));
  title.textContent=modes.find(([k])=>k===mode)?.[1]||'Design Studio 4.0';
  host.scrollTop=0;
  panel.classList.toggle('menu47',!mode);
  if(!mode){
   const favs=readWork().favs||[];
   for(const [i,[key,label,hint]] of [...modes.entries()].sort((a,b)=>Number(favs.includes(b[1][0]))-Number(favs.includes(a[1][0])))){
    const b=document.createElement('button');b.dataset.tool=key;
    b.title=(['3.1','3.2','4.1','3.4','3.5','3.6','4.2','3.8','4.3','4.4','4.5'][i])+' · '+label;
    b.innerHTML=glyph(symbols[i])+'<b>'+label+'</b><span>'+hint+'</span>'+glyph('M10 6l6 6-6 6');b.onclick=()=>show(key);host.append(b);
   }
   return;
  }
  const bridge=q('chooseGlobal').lab?.();
  if(!bridge){notify('Pričekaj učitavanje radne verzije ili odaberi Postojeće.');return}
  const opts={modes,show,...api,...bridge,host,mode,notify,choices:bridge.values(+q('device').value),
   visit:(path,role)=>{hide();api.visit(path,role)},
   save:(row,n)=>{const saved=bridge.save(row,n);notify(saved?'Spremljeno u Moje odabire.':'Samo u ovoj kartici.');return saved},
   select:el=>document.dispatchEvent(new CustomEvent('studio-inspect',{detail:el}))};
  const tool=[lens,lens,gallery,gallery,health,health,autopilot,autopilot,finalists,desk,desk][modes.findIndex(([k])=>k===mode)];
  cleanup=tool(opts);
 }
 entry.onclick=()=>show();back.onclick=()=>show();close.onclick=hide;
 move.onclick=()=>panel.classList.toggle('left3');
 panel.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
 const remember=()=>{
  const path=q('route').value,role=q('role').value;
  writeWork({recent:[{path,role},...(readWork().recent||[]).filter(r=>r.path!==path||r.role!==role)].slice(0,18)});
 };
 remember();api.frame.addEventListener('load',()=>{remember();if(current)show()});
 document.addEventListener('keydown',e=>{
  if(!e.altKey||e.repeat||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return;
  if(e.code==='KeyW'){e.preventDefault();show('desk')}
  if(e.code==='KeyZ'){const b=q('chooseGlobal').lab?.(),n=b?.cursor+(e.shiftKey?1:-1);if(b?.timeline[n]){e.preventDefault();hide();b.travel(n);document.dispatchEvent(new CustomEvent('live-note',{detail:e.shiftKey?'Ponovljeno':'Poništeno'}))}}
 });
 q('preview41').addEventListener('click',hide);
 q('chooseGlobal').addEventListener('click',hide);
 const quick=document.createElement('button');quick.id='labQuick';quick.textContent='Alati usporedbe';
 q('pair41').append(quick);quick.onclick=()=>show('compare');
}
