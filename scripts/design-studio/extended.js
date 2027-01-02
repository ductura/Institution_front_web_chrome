// Append only: profile indices before 2.20 are stable.
export function extend(add, groups, {px,space,steps,tints,intensity,labels,shadows,weights,heights,widths,time}) {
 const colors=['#489eff','#26b6b0','#aa83fa','#f6b647','#fa8072','#41bb89','#e874bc','#889299','#55c3ed'];
 const names=['Plava','Tirkizna','Ljubičasta','Jantarna','Koraljna','Zelena','Ružičasta','Siva','Nebeska'];
 const radius=px(steps), pad=px(space);
 let index=groups.length;
 const section=(title,selector)=>{
  const group=index++;
  groups.push('2.'+(group+5)+' '+title);
  return (name,property,values,text,sel=selector)=>add(group,name,sel,property,values,text);
 };
 let field=section('Dubina sučelja','dialog,[role=dialog],.appearancePanel,[popover]');
 field('Visina sjene','box-shadow',shadows,labels);
 field('Sjaj unutarnjeg ruba','outline',tints.map(c=>'1px solid '+c),intensity);
 field('Odlesak površine','background-image',tints.map(c=>'linear-gradient(145deg,'+c+',transparent 55%)'),intensity);
 const badge='[data-card-detail=workState],[data-status],[data-priority],.badge,.statusBadge,[class*="Badge_"]';
 field=section('Statusi i prioriteti',badge);
 field('Oblik oznake','border-radius',radius);
 field('Boja oznake','background-color',colors.map(c=>'color-mix(in srgb,'+c+' 16%,transparent)'),names);
 field('Naglasak prioriteta','font-weight',weights,null,'[data-card-detail=urgency],[data-priority],.priority,[data-task-status][data-late=true][class*="_soon_"],[data-task-status]:is([class*="_soon_"],[class*="_late_"]) [data-card-detail=remaining]');
 const card='[data-view="Mreža"] li[data-kind],[data-card],section[class*="_card_"],.card,article,[class*="Card_"]';
 field=section('Kartice sadržaja',card);
 field('Obrub kartice','outline',widths.map(v=>v+' solid #80808055'),widths);
 field('Prostor u kartici','padding',pad);
 field('Kartica pod mišem','background-color',tints,intensity,':is('+card+'):hover');
 field=section('Tablice i popisi','tbody tr,[role=row],li[data-kind]');
 field('Visina retka','height',heights);
 field('Parni redci','background-color',tints,intensity,':is(tbody tr,[role=row],li[data-kind]):nth-child(even)');
 field('Zaglavlje tablice','@sticky',['sticky','static'],['Fiksno','Pomično'],'thead th');
 const menu='[role=menu],[role=listbox],[popover]:not(dialog)';
 field=section('Skočni izbornici',menu);
 field('Širina izbornika','inline-size',px([180,200,220,240,260,280,300,340,380]));
 field('Poravnanje izbornika','justify-self',['start','center','end'],['Početak','Sredina','Kraj']);
 field('Otvaranje izbornika','@enter',['fade','up','down','scale'],['Pojava','Prema gore','Prema dolje','Povećanje']);
 field('Način otvaranja','@open',['click','hover'],['Klik','Zadržavanje miša'],'button[aria-haspopup=menu][aria-expanded=false]');
 field=section('Obrasci','form input:not([type=checkbox],[type=radio]),form textarea');
 field('Položaj oznake','flex-direction',['column','row','row-reverse'],['Iznad','Lijevo','Desno'],'form label:has(input,select,textarea)');
 field('Pozadina polja','background-color',tints,intensity);
 field('Obrub kod pogreške','outline',widths.map(v=>v+' solid #ed6767'),widths,'[aria-invalid=true],form :user-invalid');
 field('Poruka pogreške','font-size',px([12,13,14,15,16,17,18,19,20]),null,'form [role=alert],[role=alert][data-live-special]:not([hidden])');
 // The task skeleton has a separate, visually hidden status label. Only style its loading bar.
 const loadingBar='[role=status][aria-busy=true]>[aria-hidden=true][class*="_controls_"]:empty';
 field=section('Učitavanje','[aria-busy=true]:empty:not(button,input),.skeleton,[class*="_skeleton_"],[data-loading-placeholder],'+loadingBar);
 field('Način učitavanja','@load',['skeleton','spin','reveal'],['Kostur','Kružni indikator','Postupno']);
 field('Boja indikatora','color',colors,names);
 // Other data-empty markers include colour swatches and unoccupied calendar days.
 const empty=':is([data-empty]:has(h2,h3,p),[data-empty][role=status],.emptyState,[class*="_empty_"],[class*="EmptyState"],[class*="_state_"]>[class*="_card_"]:has(>form input[name=kod]))';
 field=section('Prazna stanja',empty);
 field('Poravnanje poruke','text-align',['start','center','end'],['Početak','Sredina','Kraj']);
 field('Veličina ilustracije','max-inline-size',px([48,64,80,96,112,128,144,160,192]),null,empty+' :is(img,svg):not(button *,a *)');
 field('Glavna radnja','font-weight',weights,null,empty+' button:not([aria-label^="Zatvori"])');
 const toast='[role=status]>[data-tone],[data-toast],.toast,[class*="Toast_"]';
 field=section('Prolazne obavijesti',toast);
 field('Sidro obavijesti','@anchor',['tl','tr','bl','br'],['Gore lijevo','Gore desno','Dolje lijevo','Dolje desno'],'section:has(>[role=status]+[role=alert]),[data-toaster],.toaster,.toastContainer');
 field('Redoslijed poruka','flex-direction',['column','column-reverse'],['Odozgo','Odozdo'],'section:has(>[role=status]+[role=alert]),[data-toaster],.toaster,.toastContainer');
 field('Trajanje prikaza','@life',[2,3,4,5,6,7,8,9,10].map(String),[2,3,4,5,6,7,8,9,10].map(n=>n+' s'));
 field('Nestajanje','@exit',time);
 field=section('Kalendari','button[data-slot][aria-pressed],[data-day],[data-date],.calendarDay,[role=grid] [role=gridcell]');
 field('Veličina datuma','font-size',px([12,13,14,15,16,17,18,19,20]));
 field('Odabrani datum','border-radius',radius,null,'button[data-slot][aria-pressed=true],button[aria-controls="month-agenda"][aria-pressed=true],button[data-day][aria-pressed=true],[data-date][aria-selected=true],[role=gridcell][aria-selected=true],.calendarDay[aria-pressed=true]');
 field('Oznake događaja','background-color',colors,names,'[data-day][data-due] b,[data-event],.calendarEvent');
 field=section('Grafikoni','[data-chart],.recharts-wrapper');
 field('Paleta serija','@palette',colors,names);
 field('Debljina linije','stroke-width',px([1,1.5,2,2.5,3,3.5,4,5,6]),null,'.recharts-line-curve,[data-chart] path[fill=none]');
 field('Položaj legende','text-align',['left','center','right'],['Lijevo','Sredina','Desno'],'.recharts-legend-wrapper,[data-legend]');
 field('Kutovi stupaca','rx',radius,null,'[data-chart] rect,.recharts-bar rect');
 field=section('Avatari','[class*="_avatar_"],[data-avatar],.avatar,[class*="Avatar_"]');
 field('Oblik avatara','border-radius',[...radius,'50%']);
 field('Veličina avatara','@size',px([24,28,32,36,40,44,48,56,64]));
 field('Inicijali','font-weight',weights);
 field('Indikator aktivnosti','background-color',colors,names,'[data-presence=online],.onlineDot,[data-live-activity]');
 field=section('Pomicanje','main,[data-scroll],dialog,[role=dialog],.appearancePanel,[data-panel-scroll],[class*="_scroll_"],[class*="_items_"],[class*="_scroller_"],[class*="_list_"],[class*="_body_"]');
 field('Širina klizača','scrollbar-width',['auto','thin','none'],['Zadana','Tanka','Skrivena']);
 field('Boja klizača','scrollbar-color',colors.map(c=>c+' transparent'),names);
 field('Pomicanje','scroll-behavior',['auto','smooth'],['Odmah','Glatko']);
 field=section('Savjeti','[role=tooltip]');
 field('Odgoda savjeta','@delay',time);
 field('Širina savjeta','max-inline-size',px([140,160,180,200,220,240,260,280,320]));
 field('Pomak savjeta','translate',[-16,-12,-8,-4,0,4,8,12,16].map(n=>'0 '+n+'px'));
 field('Kutovi savjeta','border-radius',radius);
 field=section('Mobilne interakcije','[data-sheet],[role=dialog],dialog');
 field('Donji panel','@bottom',['end','center'],['Uz dno','U sredini']);
 field('Povlačenje za zatvaranje','@swipe',['off','60','90','120'],['Isključeno','60 px','90 px','120 px']);
 field('Veličina dodira','@touch',heights,null,'button,[role=button],select');
 field=section('Prilagodljivi raspored','[data-view="Mreža"] ul:has(>li[data-kind]),[data-auto-grid],.cardGrid,.cardsGrid,[class*="CardGrid"]');
 field('Najmanja širina stupca','grid-template-columns',[160,180,220,240,260,280,320,360,400].map(v=>'repeat(auto-fit,minmax(min(100%,'+v+'px),1fr))'),px([160,180,220,240,260,280,320,360,400]));
 field('Razmak stupaca','column-gap',pad);
 field('Prijelom alatne trake','flex-wrap',['wrap','nowrap'],['U više redova','U jednom redu'],'[role=toolbar]');
 const alpha=['.35','.4','.45','.5','.55','.6','.7','.8','.9'];
 const pct=alpha.map(x=>Math.round(x*100)+' %');
 const small=px([10,11,12,13,14,15,16,17,18]);
 field=section('Onemogućene kontrole',':disabled,[aria-disabled=true]');
 field('Vidljivost onemogućene kontrole','opacity',alpha,pct);
 field('Pozadina onemogućene kontrole','background-color',tints,intensity);
 field('Pokazivač zabrane','cursor',['default','not-allowed','auto'],['Strelica','Zabrana','Automatski']);
 field=section('Aktivna i pritisnuta stanja','[aria-pressed=true],[role=tab][aria-selected=true],[aria-current=page],button:active');
 field('Ispuna odabira','background-color',tints,intensity);
 field('Debljina aktivnog teksta','font-weight',weights);
 field('Zaobljenje odabira','border-radius',radius);
 field=section('Povlačenje i premještanje','[data-nav-source40],[draggable=true],[data-drag-handle],[data-dragging=true],[aria-grabbed=true]');
 field('Pokazivač povlačenja','cursor',['grab','move','auto'],['Ruka','Pomicanje','Automatski']);
 field('Sjena tijekom povlačenja','box-shadow',shadows,labels,'[data-nav-moving40],[data-dragging=true],[aria-grabbed=true],[draggable=true]:active');
 field('Boja mjesta ispuštanja','background-color',tints,intensity,'[data-nav-over40],[data-drop-target],[data-drag-over=true]');
 field=section('Klizači','input[type=range],[role=slider]');
 field('Boja klizača','accent-color',colors,names);
 field('Visina klizača','min-height',heights);
 field('Odmak klizača','margin-block',pad);
 field=section('Istaknuti rezultati',':is([role=listbox],[role=search],[data-search-results],[role=option]) mark:not([data-comment],[data-slot]),[data-search-match],[data-highlight=search]');
 field('Pozadina rezultata','background-color',colors.map(c=>'color-mix(in srgb,'+c+' 32%,transparent)'),names);
 field('Zaobljenje rezultata','border-radius',radius);
 field('Debljina pronađenog teksta','font-weight',weights);
 field=section('Tipkovnički prečaci','kbd,[data-shortcut]');
 field('Veličina oznake tipke','font-size',small);
 field('Zaobljenje tipke','border-radius',radius);
 field('Unutarnji razmak tipke','padding-inline',pad);
 field=section('Privitci i datoteke','[data-attachment],[data-file],a[download],input[type=file]');
 field('Pozadina privitka','background-color',tints,intensity);
 field('Kutovi privitka','border-radius',radius);
 field('Odmak sadržaja privitka','padding-block',pad);
 field=section('Brojači i ograničenja','[data-counter],[data-char-count],[data-character-count],output[for]');
 field('Veličina brojača','font-size',small);
 field('Debljina brojki','font-weight',weights);
 field('Boja brojača','color',colors,names);
 field=section('Koraci i napredak','progress,[role=progressbar],[aria-current=step],[data-step]');
 field('Boja napretka','accent-color',colors,names);
 field('Zaobljenje koraka','border-radius',radius);
 field('Pozadina koraka','background-color',tints,intensity);
 // Append to preserve existing profile IDs, display in Izgled.
 const levels=Array.from({length:41},(_,i)=>i+70);
 add(0,'Svjetlina sučelja','main,section,button','@brightness',levels,levels.map(x=>x+' %'));
 add(0,'Vlastita boja naglaska','button,a,[role=tab]','@hex',colors,names);
}

export const isHex=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
export function lightFilter(n){
 if(!Number.isInteger(n)||n<70||n>110||n===100)return 'none';
 return n<100?'brightness('+n+'%)':'contrast('+(200-n)+'%) brightness('+n+'%)';
}

const guard=':not(aside[data-here],aside[data-here] *,[class*="_taskDock_"] *,[data-rail-art],.ds21,.ds21 *,.ProseMirror,.ProseMirror *,[contenteditable],[contenteditable] *,aside[data-open] *,[data-sidebar],[data-sidebar] *,[data-side-shell-nav],[data-side-shell-nav] *)';
// Navigation settings mount their dialog as a portal outside #root. Only its explicit actions opt in.
export const match=s=>(/data-nav-(source|moving|over)40|Favorit |Uredi navigaciju/.test(s)?':is(#root,body>dialog[aria-label="Uredi navigaciju"])':'#root')+' :is('+s+')'+guard;
export function renderRules(d,extra,values,stop){
 const special={},rules=[];
 const small='@media(max-width:700px),(pointer:coarse)';
 function rule(s,styles,media=''){
  const body=s+'{'+styles.split(';').filter(Boolean).join('!important;')+'!important}';
  rules.push(media?media+'{'+body+'}':body);
 }
 if(!stop)rules.push('@keyframes dsFade{from{opacity:0}}@keyframes dsSpin{to{rotate:360deg}}@keyframes dsOut{to{opacity:0;visibility:hidden}}');
 extra.forEach(([,name,selector,p,opts],i)=>{
  if(values[i]==='')return;
  const v=opts[+values[i]],s='html[data-design-variant=b] '+match(selector);
  if(p==='@brightness'){
   if(v&&v!==100)rule('html[data-design-variant=b]','filter:'+lightFilter(v));
   return;
  }
  if(p==='@hex'){
   const color=isHex(values[i])?values[i]:v;
   if(isHex(color)){
    const r='html[data-design-variant=b][data-design-variant=b]';
    rule(r+','+r+' :is(body,[data-page=true],[data-task-desk],.appearancePanel,dialog[open],[data-center])',
     '--ds21:'+color+';--ds21light:'+color+';--accent:'+color+';--page-accent:'+color+';--motion-blue:'+color+';--accent-soft:color-mix(in srgb,'+color+' 15%,transparent);--study-tint:color-mix(in srgb,'+color+' 14%,transparent);--task-tint:var(--study-tint);--accent-hover:color-mix(in srgb,'+color+' 84%,var(--ink))');
   }
   return;
  }
  if(p.startsWith('@'))special[p]=v;
  if(stop&&['transition-duration','scroll-behavior','@enter','@delay'].includes(p))return;
  switch(p){
   case '@sticky':rule(s,'position:'+v+';top:0;z-index:1;background-color:var(--card,Canvas)');break;
   case '@size':rule(s,'width:'+v+';height:'+v);break;
   case '@touch':rule(s,'min-height:'+v+';min-width:'+v,small);break;
   case '@bottom':rule(s,'margin-block:'+(v==='end'?'auto 0':'auto')+';align-self:'+v+';max-height:96dvh',small);break;
   case '@anchor':rule(s,'position:fixed;inset:auto;'+(v[0]==='t'?'top':'bottom')+':16px;'+(v[1]==='l'?'left':'right')+':16px;transform:none;translate:none;max-width:calc(100vw - 32px)');break;
   case '@palette':
    // The WEB aggregate chart has a stacked SVG and matching legend markers.
    ['submitted','inProgress','notStarted'].forEach((stage,n)=>{
     const color='color-mix(in srgb,'+v+' '+(100-22*n)+'%,currentColor)';
     rule(s+' rect[data-stage="'+stage+'"]','fill:'+color);
     rule(s+' [data-measure="'+stage+'"]','--stage:'+color);
    });
    for(let n=0;n<6;n++){
     const c='color-mix(in srgb,'+v+' '+(100-10*n)+'%,currentColor)';
     rule(s+' :is([data-series="'+n+'"],.recharts-bar:nth-of-type('+(n+1)+') rect)','fill:'+c);
     rule(s+' .recharts-line:nth-of-type('+(n+1)+') path','stroke:'+c);
    } break;
   case '@delay':rule(s,'animation:dsFade 100ms '+v+' backwards');break;
   case '@enter':
    rules.push('@keyframes dsEnter{from{opacity:0;transform:'+({up:'translateY(6px)',down:'translateY(-6px)',scale:'scale(.96)',fade:'none'})[v]+'}}');
    rule(s,'animation:dsEnter 180ms ease-out');break;
   case '@load':
    if(v==='spin')rule(s,'display:block;width:24px;height:24px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%'+(stop?'':';animation:dsSpin .9s linear infinite'));
    else rule(s,'min-height:16px;background:currentColor;opacity:.2;border-radius:6px'+(stop?'':';animation:dsFade '+(v==='reveal'?'.8s ease-out':'1s alternate infinite')));
    break;
   case '@life':case '@exit':case '@open':case '@swipe':break;
   default:
    if(i===242-23)rule(s+':is(a[download],input[type=file])','background-color:color-mix(in srgb,var(--accent,#55acff) 12%,transparent)');
    if(i===200-23)rule(s+':is(button)','background-color:color-mix(in srgb,var(--accent,#55acff) 18%,transparent)');
    if(p==='text-align'&&i===192-23)rule(s+':has(>form input[name=kod])>:is(h2,p)','justify-self:stretch;text-align:'+v);
    if(p==='color'&&selector.includes('[aria-busy=true]'))rule(s+':empty','background-color:currentColor');
    // CommandPalette sets the label weight on a span inside the option.
    if(i===53-23)rule(s+':is([role=option])>span','font-weight:'+v);
    if(p==='border-width'&&parseFloat(v)>0)rule(s,'border-style:solid');
    if(p==='border-bottom-width'&&selector==='[role=tab][aria-selected=true]'&&parseFloat(v)>0)rule(s,'border-bottom-style:solid');
    // A standalone width or color choice must paint a line, while explicit none/0 still wins.
    if(i>=85-23&&i<=99-23){
     const n=i-(i-(85-23))%3,side=n===88-23?'bottom':'top';
     if(values[n]==='')rule(s,'border-'+side+'-width:1px');
     if(values[n+1]==='')rule(s,'border-'+side+'-style:solid');
    }
    if(i===172-23)rule(s+':is(dialog,[role=dialog],.appearancePanel)','--panel-focus-image:'+v);
    if(p==='justify-self'){
     // The search list is in a block, so justify-self alone has no effect at full width.
     rule(s+':is([role=listbox][aria-label="Pretraga"])','max-inline-size:min(94%,calc(100vw - 24px));margin-inline:'+({start:'0 auto',center:'auto',end:'auto 0'})[v]);
    }
    if(p==='flex-direction')rule(s,'display:flex');
    if(p==='inline-size')rule(s,'max-inline-size:calc(100vw - 24px)');
    rule(s,p+':'+v+(typeof v==='number'?'px':''));
  }
 });
 if(special['@life']||special['@exit']){
  const s='html[data-design-variant=b] '+match(extra.find(x=>x[3]==='@life')[2])+':not([data-tone=error],[role=alert])';
  if(stop)rules.push('@keyframes dsOut{to{visibility:hidden}}');
  rule(s,'animation:dsOut '+(stop?'0ms':special['@exit']||'180ms')+' '+(special['@life']||5)+'s forwards');
  rule(s+':is(:hover,:focus-within)','animation-play-state:paused');
 }
 return {css:rules.join('\n'),special};
}

export function gestures(d,options){
 let start,timer;
 const onOver=e=>{
  if(options()['@open']!=='hover'||e.pointerType!=='mouse')return;
  const b=e.target.closest(match('button[aria-haspopup=menu][aria-expanded=false]'));
  clearTimeout(timer);
  if(b)timer=setTimeout(()=>{if(options()["@open"]==="hover"&&b.isConnected&&b.matches(':hover[aria-expanded=false]'))b.click()},350);
 };
 const down=e=>{
  start=null;
  const panel=e.target.closest(match('[data-sheet],dialog,[role=dialog]'));
  if(panel&&e.pointerType==='touch'&&e.isPrimary&&panel.scrollTop===0&&e.clientY-panel.getBoundingClientRect().top<64&&!e.target.closest('button,a,input,textarea,select'))start={panel,y:e.clientY,x:e.clientX,id:e.pointerId};
 };
 const up=e=>{
  const a=start;start=null;
  if(a&&a.id===e.pointerId&&Math.abs(e.clientX-a.x)<45&&e.clientY-a.y>Number(options()['@swipe']))
   a.panel.querySelector('button[aria-label="Zatvori"],button[title="Zatvori"],button[aria-label="Zatvori pretragu"]')?.click();
 };
 d.addEventListener('pointerover',onOver,true);d.addEventListener('pointerdown',down,true);d.addEventListener('pointerup',up,true);
 return ()=>{clearTimeout(timer);d.removeEventListener('pointerover',onOver,true);d.removeEventListener('pointerdown',down,true);d.removeEventListener('pointerup',up,true)};
}
