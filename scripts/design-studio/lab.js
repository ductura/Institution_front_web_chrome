import {lens} from './lens.js';
import {gallery} from './gallery.js';
import {health} from './health.js';
import {autopilot} from './autopilot.js';
const modes=[
 ['compare','Usporedba','Klizač, razlike i povezani klikovi'],
 ['inspect','Elementi','Mjere, fokus i prijenos stila'],
 ['tournament','Turnir dizajna','Odaberi između dvije ili četiri varijante'],
 ['atlas','Atlas ekrana','Pretraži sve uloge i otvori ekran'],
 ['health','Kvaliteta','Čitljivost, odstupanja i interakcije'],
 ['stress','Test prikaza','Dimenzije, sadržaj, pokret i vid'],
 ['dna','DNA i Autopilot','Izvedi stil iz uzoraka i provjeri ekrane'],
 ['guardian','Design Guardian','Provjeri pravila za objavu']
];
export function lab(api){
 const q=id=>document.getElementById(id);
 const entry=document.createElement('button');entry.id='labOpen';entry.textContent='Design Studio 3.0';
 q('toolHead41').after(entry);
 const panel=document.createElement('aside');panel.id='lab3';panel.hidden=true;
 panel.innerHTML='<div class="top3"><button aria-label="Svi alati">‹</button><strong>Design Studio 3.0</strong><button title="Premjesti" aria-label="Premjesti">⇄</button><button aria-label="Zatvori alate">×</button></div><div class="host3"></div><output role="status"></output>';
 document.body.append(panel);
 const [back,move,close]=panel.querySelectorAll('button'),title=panel.querySelector('strong'),host=panel.querySelector('.host3'),status=panel.querySelector('output');
 const notify=t=>status.textContent=t;
 let cleanup,current;
 function clear(){
  cleanup?.();cleanup=null;host.replaceChildren();notify('');current=null;
 }
 function hide(){clear();panel.hidden=true}
 function show(mode){
  clear();current=mode;panel.hidden=false;back.hidden=!mode;move.hidden=!['inspect','compare','stress','health','dna','guardian'].includes(mode);
  panel.classList.toggle('large3',['tournament','atlas'].includes(mode));
  title.textContent=modes.find(([k])=>k===mode)?.[1]||'Design Studio 3.0';
  if(!mode){
   for(const [i,[key,label,hint]] of modes.entries()){
    const b=document.createElement('button');b.dataset.tool=key;
    b.innerHTML='<small>3.'+(i+1)+'</small><b>'+label+'</b><span>'+hint+'</span>';b.onclick=()=>show(key);host.append(b);
   }
   return;
  }
  const bridge=q('chooseGlobal').lab?.();
  if(!bridge){notify('Pričekaj učitavanje radne verzije ili odaberi Postojeće.');return}
  const opts={...api,...bridge,host,mode,notify,choices:bridge.values(+q('device').value),
   visit:(path,role)=>{hide();api.visit(path,role)},
   save:(row,n)=>{const saved=bridge.save(row,n);notify(saved?'Spremljeno u Moje odabire.':'Samo u ovoj kartici.');return saved},
   select:el=>document.dispatchEvent(new CustomEvent('studio-inspect',{detail:el}))};
  const tool=[lens,lens,gallery,gallery,health,health,autopilot,autopilot][modes.findIndex(([k])=>k===mode)];
  cleanup=tool(opts);
 }
 entry.onclick=()=>show();back.onclick=()=>show();close.onclick=hide;
 move.onclick=()=>panel.classList.toggle('left3');
 panel.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
 api.frame.addEventListener('load',()=>{if(current)show()});
 q('preview41').addEventListener('click',hide);
 q('chooseGlobal').addEventListener('click',hide);
 const quick=document.createElement('button');quick.id='labQuick';quick.textContent='Alati usporedbe';
 q('pair41').append(quick);quick.onclick=()=>show('compare');
}
