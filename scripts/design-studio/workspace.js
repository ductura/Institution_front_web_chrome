// One shell for Design Live. The embedded application keeps its own sidebar and dialogs.
const svg=path=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
const icons={
 back:'M14 5l-7 7 7 7',find:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 role:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 compare:'M3 5h18v14H3zM12 3v18',inspect:'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
 preview:'M2 12Q12-3 22 12Q12 27 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 more:'M5 12h.2M12 12h.2M19 12h.2',device:'M3 9V4h5M16 4h5v5M3 15v5h5m8 0h5v-5',
 desktop:'M2 4h20v13H2zM12 17v4M8 21h8',tablet:'M5 2h14v20H5zM11 19h2',mobile:'M7 2h10v20H7zM11 19h2',
 look:'M4 7h3m5 0h8M4 17h8m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'
};
export function workspace({q,frame,route,roles,device,paths,label,shortcuts,compare,study}){
 if(document.documentElement.hasAttribute('data-trio'))return ()=>{};
 const bar=document.querySelector('body>header'),tools=document.createElement('div'),finder=q('finder');
 tools.id='tools41';tools.popover='auto';tools.setAttribute('aria-label','Dodatni alati');document.body.append(tools);
 const el=(parent,tag,id,text='')=>{const x=document.createElement(tag);if(id)x.id=id;x.textContent=text;parent.append(x);return x};
 const button=(h,id,title,click)=>{const b=el(h,'button',id,title);b.onclick=click;return b};
 const decorate=(b,icon,title,visible=false)=>{
  b.title=title;b.setAttribute('aria-label',title);b.innerHTML=svg(icons[icon]);
  if(visible)el(b,'span','',title);
 };
 const more=button(bar,'more41','Alati',null);more.popoverTargetElement=tools;
 const brand=bar.querySelector('strong'),rev=bar.querySelector('small');
 brand.textContent='Ductura';brand.title='Design Live';
 const preview=button(bar,'preview41','Pregled',()=>mode(true));
 const restore=button(document.body,'restore41','Prikaži alate',()=>mode(false));
 const stop=q('stopAudit'),drawer=q('study'),devices=el(bar,'div','devices41');
 devices.setAttribute('role','group');devices.setAttribute('aria-label','Veličina prikaza');
 const sizes=[...device.options].map((o,i)=>{
  const b=button(devices,'',o.text,()=>{device.value=o.value;device.dispatchEvent(new Event('change'))});
  decorate(b,['device','desktop','tablet','mobile'][i],o.text);return b;
 });
 const roleBox=el(bar,'label','role41');roleBox.innerHTML=svg(icons.role);roleBox.append(roles);
 const sizeBox=el(bar,'label','size41');sizeBox.append(device);
 const inspect=q('inspect'),find=q('find'),edit=q('chooseGlobal');
 for(const [b,key,title,full] of [[q('back'),'back','Natrag'],[inspect,'inspect','Uredi',true],[preview,'preview','Pregled',true],[restore,'inspect','Prikaži alate'],[more,'more','Dodatni alati'],[find,'find','Pretraži ekrane',true],[edit,'look','Odaberi izgled',true]])decorate(b,key,title,full);
 const head=el(tools,'div','toolHead41','Alati');button(head,'','Zatvori',()=>tools.hidePopover());
 const group=t=>{el(tools,'small','',t);return el(tools,'div','')};
 const quick=group('Brzi pristup');
 const links=el(finder,'div','links41');finder.insertBefore(links,q('results'));
 for(const [id,title,run] of shortcuts){
  for(const parent of [quick,links]){
   const b=button(parent,parent===quick?id+'41':'',title,()=>{
    if(finder.open)finder.close();tools.hidePopover();
    if(!q('inspectbar').hidden)inspect.click();
    run();
   });
   b.dataset.action=id;
  }
 }
 const view=group('Prikaz');
 view.append(q('zoom'),q('phase'),q('theme'),q('latest'));
 const design=group('Dizajn');
 button(design,'edit41','Uredi element',()=>inspect.click());
 design.append(q('configOpen'),q('proposal'),q('baseline'));
 q('proposal').textContent='Postojeće';q('baseline').textContent='Prethodna verzija';
 const old=group('Izvori i usporedba');
 old.append(q('source'),q('reference'),q('studio'));
 q('reference').textContent='Izvornik';q('studio').textContent='Privatni Studio';
 button(old,'legacy41','Usporedi s prethodnom',()=>compare(true));
 el(tools,'small','',rev.textContent+' · '+paths.length+' ekrana');
 drawer.hidden=true;drawer.setAttribute('inert','');drawer.style.display='none';
 drawer.append(route,q('studyOpen'));q('studyOpen').hidden=true;
 bar.replaceChildren(brand,q('back'),roleBox,find,devices,sizeBox,q('compare'),inspect,edit,preview,more);
 bar.after(stop);
 const pair=el(document.body,'div','pair41');document.querySelector('main').before(pair);
 const left=el(pair,'span','','Postojeće'),right=el(pair,'span','','Radna verzija');
 const toast=el(document.body,'div','toast41');toast.setAttribute('role','status');
 let timer;
 document.addEventListener('live-note',e=>{toast.textContent=e.detail;clearTimeout(timer);timer=setTimeout(()=>toast.textContent='',3600)});
 const search=finder.querySelector('input');search.placeholder='Pretraži '+paths.length+' ekrana i sve uloge';
 search.onkeydown=e=>{if(e.key==='Enter')q('results').querySelector('button')?.click()};
 tools.addEventListener('click',e=>{if(e.target.closest('button,a'))tools.hidePopover()});
 function mode(clean){
  if(clean){
   tools.hidePopover();
   if(!q('inspectbar').hidden)inspect.click();
   if(q('compare').getAttribute('aria-pressed')==='true')q('compare').click();
  }
  document.body.toggleAttribute('data-clean',clean);restore.hidden=!clean;
  if(!clean)preview.focus({preventScroll:true});
 }
 restore.hidden=true;restore.title='Prikaži alate (Alt+D)';preview.title='Pregled aplikacije (Alt+D)';
 const onKey=e=>{
  if(!e.altKey||e.ctrlKey||e.metaKey||e.repeat||document.querySelector('dialog[open]'))return;
  if(e.code==='KeyD'){e.preventDefault();mode(restore.hidden)}
  if(e.code==='KeyK'&&restore.hidden){e.preventDefault();find.click()}
 };
 document.addEventListener('keydown',onKey);
 frame.addEventListener('load',()=>frame.contentDocument?.addEventListener('keydown',onKey));
 const refresh=()=>{
  const text=label(route.value);
  find.querySelector('span').textContent=text;find.title=text+' · Svi ekrani (Alt+K)';
  sizeBox.querySelector('svg')?.remove();sizeBox.insertAdjacentHTML('afterbegin',sizes[device.selectedIndex].innerHTML);
  sizes.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===device.selectedIndex)));
  roleBox.title=roles.selectedOptions[0].text;
  if(!document.getElementById('mobileEdit41')){
   const exit=button(q('inspectbar'),'mobileEdit41','Zatvori',()=>inspect.click());
   exit.title='Zatvori uređivanje';
  }
  const {active,legacy,archive}=study();
  decorate(q('compare'),'compare',active?'Završi usporedbu':'Usporedi',true);
  pair.hidden=!active;left.textContent=archive?'v153':legacy?'Prethodna verzija':'Postojeće';
  right.textContent=archive||legacy?'WEB':'Radna verzija';
  for(const x of document.querySelectorAll('[data-action]'))x.hidden=roles.value==='public'&&x.dataset.action!=='tasks';
  q('legacy41').disabled=archive||active;
 };
 refresh();return refresh;
}
