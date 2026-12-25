// Prototip izgleda reprodukcije. Zapis se slaže iz triju verzija oglednog rada; nema veze s poslužiteljem.
const $=s=>document.querySelector(s),h=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const I=n=>{if(!GLYPHS[n])throw Error('ikona '+n);return `<svg viewBox="0 0 24 24" aria-hidden="true">${GLYPHS[n]}</svg>`};
const blokovi=SAMPLE.chapters.flatMap((c,ci)=>c.blocks.map((b,bi)=>({id:b[0],v:b.slice(1),ci,mj:`${c.title}, odlomak ${bi+1}`})));
const poId=Object.fromEntries(blokovi.map(b=>[b.id,b]));
const SES=[{dan:'2. 12. 2026.',v:0,pog:[0,1,2]},{dan:'4. 12. 2026.',v:0,pog:[3,4,5,6]},{dan:'9. 12. 2026.',v:1,pog:[0,1,2]},{dan:'11. 12. 2026.',v:1,pog:[3,4,5,6]},{dan:'16. 12. 2026.',v:2,pog:[0,1,2]},{dan:'18. 12. 2026.',v:2,pog:[3,4,5,6]}];

// razlika po riječima, skupljena u nekoliko većih zahvata
function zahvati(a,b){
 const A=a.match(/\S+\s*/g)||[],B=b.match(/\S+\s*/g)||[],n=A.length,m=B.length,t=Array.from({length:n+1},()=>new Uint16Array(m+1));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)t[i][j]=A[i]===B[j]?t[i+1][j+1]+1:Math.max(t[i+1][j],t[i][j+1]);
 const o=[];let i=0,j=0,z=null,isto=0;
 while(i<n||j<m){
  if(i<n&&j<m&&A[i]===B[j]){if(z){z.rep.push(A[i]);if(++isto>3){z=null}}i++;j++;continue}
  if(!z){z={i,j,rep:[]};o.push(z)}isto=0;z.rep=[];
  if(j>=m||(i<n&&t[i+1][j]>=t[i][j+1]))i++;else j++;z.i2=i;z.j2=j}
 return o.map(z=>({poc:B.slice(0,z.j).join('').length,van:A.slice(z.i,z.i2).join(''),nov:B.slice(z.j,z.j2).join('')}))
}
const DOG=[];{
 const st={};
 SES.forEach((s,si)=>{s.prvi=DOG.length;
  for(const b of blokovi.filter(b=>s.pog.includes(b.ci))){const cilj=b.v[s.v],sad=st[b.id]||'';if(cilj===sad)continue;
   for(const z of zahvati(sad,cilj)){
    const vrsta=b.id==='q'||b.id==='s'?'lijep':b.id==='d'&&s.v===2&&z.van?'prij':z.van&&!z.nov?'bris':z.van?'izmj':'utip';
    const prije=st[b.id]||'';st[b.id]=prije.slice(0,z.poc)+z.nov+prije.slice(z.poc+z.van.length);
    DOG.push({b:b.id,s:si,vrsta,...z,prije,poslije:st[b.id]})}}
  s.zadnji=DOG.length-1;if(si%2)DOG[s.zadnji].predaja=(si+1)/2});
}
const VR={utip:['Utipkavanje','Keyboard','Utipkano'],izmj:['Izmjena','PenLine','Izmijenjeno'],bris:['Brisanje','Eraser','Izbrisano'],lijep:['Lijepljenje','ClipboardList','Zalijepljeno'],prij:['Prihvaćen prijedlog','CheckCheck','Prijedlog']};
const U=new URLSearchParams(location.search);
const S={n:0,dio:1,igra:false,brz:2,nacin:'smart',stani:false,tab:'promjene',opseg:'sve',staze:false,sam:false,uspor:false,prije:false,moje:new Set(),tema:U.get('tema')||'app',tz:1,vrste:new Set(),petlja:null,zum:'sve',fak:U.get('fakultet')||'drustveni',stanje:U.get('stanje')||'',iz:'Natrag na rad',kraj:1e9};
const uOpsegu=e=>S.opseg==='sve'||(S.opseg[0]==='p'?poId[e.b].ci===+S.opseg.slice(1):e.b===S.opseg.slice(1));
let red=DOG.map((_,i)=>i);
const N=()=>red[S.n],E=()=>DOG[N()];
const oznaka=i=>{const e=DOG[i];return e.predaja?`Predana verzija ${e.predaja}`:e.vrsta==='lijep'||e.vrsta==='prij'?VR[e.vrsta][0]:S.moje.has(i)?'Moja oznaka':''};
const imeOpsega=()=>S.opseg==='sve'?'Cijeli rad':S.opseg[0]==='p'?SAMPLE.chapters[+S.opseg.slice(1)].title:poId[S.opseg.slice(1)].mj;
const stanjeDo=k=>{const st={};for(let i=0;i<=k;i++)st[DOG[i].b]=DOG[i].poslije;return st};


const rijeci=t=>(t.match(/\S+/g)||[]).length;

// usporedba: gdje su promjene nakon predane verzije, s istim brojem kao u tijeku pisanja
function mjesta(id,t,od,lijevo,e){
 const pr=[];let pomak=0;
 for(let i=od+1;i<=N();i++){const d=DOG[i];if(d.b!==id)continue;const tu=d===e,nov=tu?d.nov.slice(0,Math.round(d.nov.length*S.dio)):d.nov;
  pr.push({i,tu,poc:lijevo?d.poc-pomak:d.poc,duz:lijevo?d.van.length:nov.length,v:d.vrsta});pomak+=d.nov.length-d.van.length}
 let o='',k=0;
 for(const p of pr){const br=red.indexOf(p.i);if(p.poc<k)continue;o+=h(t.slice(k,p.poc));k=p.poc+p.duz;const u=h(t.slice(p.poc,k)),g=br<0?'':`<button class="br" data-na="${br}" aria-label="Promjena ${br+1}, ${VR[p.v][0].toLowerCase()}">${br+1}</button>`;
  const zr=u.search(/\S+\s*$/),pr1=zr>0?u.slice(0,zr):'',kr=zr>0?u.slice(zr):u,om=x=>!x?'':lijevo?`<del>${x}</del>`:`<ins class="k-${p.v}">${x}</ins>`;o+=om(pr1)+'<span class="uz">'+om(p.duz?kr:'')+(p.tu&&!lijevo?'<span class="car"></span>':'')+(lijevo&&!p.duz?'':g)+'</span>'}
 return o+h(t.slice(k))
}
function papir(st,e,dio,kad,uz,od,lijevo){
 let o='';
 SAMPLE.chapters.forEach((c,ci)=>{const bl=c.blocks.filter(b=>st[b[0]]||e&&e.b===b[0]||uz&&uz[b[0]]);
  const vidi=S.opseg==='sve'||S.opseg==='p'+ci||bl.some(b=>'o'+b[0]===S.opseg);if(!bl.length||!vidi)return;
  const ima=bl.some(b=>st[b[0]]||e&&e.b===b[0]);o+=`<h2 data-red="${c.id}">${ima?h(c.title):''}</h2>`;
  for(const[id]of bl){if(S.opseg[0]==='o'&&'o'+id!==S.opseg)continue;const sad=e&&e.b===id;
   if(od!==undefined){let t=st[id]||'';if(sad){const k=Math.round(e.nov.length*dio);t=e.prije.slice(0,e.poc)+e.nov.slice(0,k)+e.prije.slice(e.poc+e.van.length)}
    o+=`<p ${sad?'class="sad" id="sad"':''} data-red="${id}">${mjesta(id,t,od,lijevo,E())}</p>`}
   else if(sad){const k=Math.round(e.nov.length*dio),p=e.prije.slice(0,e.poc),r=e.prije.slice(e.poc+e.van.length),brise=e.van&&(S.prije||dio<1||!e.nov);
    o+=`<p class="sad" id="sad" data-red="${id}">${h(p)}${brise?`<del>${h(e.van)}</del>`:''}${S.prije?'':`<ins class="k-${e.vrsta}">${h(e.nov.slice(0,k))}</ins><span class="car"></span>`}${h(r)}</p>`}
   else o+=`<p data-red="${id}">${h(st[id]||'')}</p>`}});
 return `<article class="papir">${kad?`<div class="kad">${h(kad)}</div>`:''}${o||'<p class="prazno">Ovdje još nema teksta.</p>'}</article>`
}
function crtajPapir(){
 const e=E(),st=stanjeDo(N()-1);let l='',od;
 if(S.uspor){od=-1;for(let i=0;i<N();i++)if(DOG[i].predaja)od=i;
  l=papir(stanjeDo(od),null,1,od<0?'Početak':`Predana verzija ${DOG[od].predaja}`,{...st,[e.b]:1},od,true)}
 $('#par').className='par'+(S.uspor?' dva':'');$('#par').innerHTML=l+papir(st,e,S.dio,S.uspor?`Sada, promjena ${S.n+1}`:S.prije?'Prije ove promjene':'',null,od,false);
 if(S.uspor&&innerWidth>900){const[a,b]=document.querySelectorAll('.papir');for(const x of a.querySelectorAll('[data-red]')){const y=b.querySelector(`[data-red="${x.dataset.red}"]`);if(y)x.style.minHeight=y.style.minHeight=Math.max(x.getBoundingClientRect().height,y.getBoundingClientRect().height)+'px'}}
}
let zadnji=null;
function kaMjestu(){const l=$('#list'),k=$('#sad');if(!k)return;const a=k.getBoundingClientRect(),b=l.getBoundingClientRect();
 if(a.top<b.top+30||a.bottom>b.bottom-30)l.scrollTop+=a.top-b.top-b.height*.3}
const kratko=(t,n=110)=>{t=t.trim();return t.length>n?t.slice(0,n).replace(/\s\S*$/,'')+' …':t};
const ikona=v=>`<span class="ik k-${v}">${I(VR[v][1])}</span>`;
function redak(i){const e=DOG[i],k=red.indexOf(i),tu=k===S.n;
 return `<li class="${tu?'tu':''}"><button class="red" data-na="${k}" ${tu?'aria-current="step"':''}>${ikona(e.vrsta)}<b class="k-${e.vrsta}">${VR[e.vrsta][0]}</b><i>${k+1}</i>${tu?`<small>${h(poId[e.b].mj)}</small>`:`<small class="izvod${e.nov?'':' van'}">${h(kratko(e.nov||e.van,64))}</small>`}</button>${tu?`<div class="vise">${e.van?`<p class="minus"><span>−</span>${h(kratko(e.van))}</p>`:''}${e.nov?`<p class="plus k-${e.vrsta}"><span>+</span><em>${h(kratko(e.nov))}</em></p>`:''}<div><button class="q" data-r="prije" aria-pressed="${S.prije}">${I('Columns2')}Prije</button><button class="q" data-r="ponovi">${I('RotateCcw')}Ponovi</button></div></div>`:''}</li>`}
const vidiVrstu=i=>!S.vrste.size||S.vrste.has(DOG[i].vrsta);
function sastav(x){const b={};x.forEach(i=>b[DOG[i].vrsta]=(b[DOG[i].vrsta]||0)+1);return Object.keys(VR).filter(v=>b[v]).map(v=>[v,b[v]])}
function crtajTijek(){
 const e=E(),ozn=red.filter(oznaka),se=[...new Set(red.map(i=>DOG[i].s))],rij=(e.nov.match(/\S+/g)||[]);
 $('#tabs').innerHTML=[['promjene','Promjene',red.length],['rijeci','Riječi',rij.length],['sesije','Sesije',se.length],['oznake','Oznake',ozn.length]].map(([k,t,b])=>`<button role="tab" id="t-${k}" data-tab="${k}" aria-controls="redci" aria-selected="${k===S.tab}" tabindex="${k===S.tab?0:-1}">${t}<span>${b}</span></button>`).join('');
 $('#vrste').hidden=S.tab!=='promjene';$('#vrste').innerHTML=sastav(red).map(([v,b])=>`<button class="k-${v}" data-vr="${v}" aria-pressed="${S.vrste.has(v)}">${I(VR[v][1])}${VR[v][2]}<span>${b}</span></button>`).join('');
 const r=$('#redci');let o='';r.setAttribute('aria-labelledby','t-'+S.tab);
 if(S.tab==='promjene')for(const s of se){const x=red.filter(i=>DOG[i].s===s&&vidiVrstu(i));if(!x.length)continue;let pog=-1;
  o+=`<div class="grupa"><b>Sesija ${s+1}</b><span>${SES[s].dan}</span></div><ul class="popis">${x.map(i=>{const c=poId[DOG[i].b].ci,p=c!==pog?`<li class="pogl">${h(SAMPLE.chapters[c].title)}</li>`:'';pog=c;return p+redak(i)+(DOG[i].predaja?`<li class="predaja">${I('Send')}Predana verzija ${DOG[i].predaja}</li>`:'')}).join('')}</ul>`}
 else if(S.tab==='rijeci')o=rij.length?`<p class="rijeci">${rij.map((w,i)=>`<button data-rijec="${(i+1)/rij.length}">${h(w)}</button>`).join(' ')}</p>`:'<p class="nema">U ovoj promjeni nema novih riječi.</p>';
 else if(S.tab==='sesije')o=`<ul class="popis">${se.map(s=>{const x=red.filter(i=>DOG[i].s===s),pl=x.reduce((a,i)=>a+rijeci(DOG[i].nov),0),mi=x.reduce((a,i)=>a+rijeci(DOG[i].van),0),pd=DOG[SES[s].zadnji].predaja;
  return `<li class="${s===e.s?'tu':''}"><button class="red" data-na="${red.indexOf(x[0])}" ${s===e.s?'aria-current="step"':''}><span class="bs">${s+1}</span><b>${SES[s].dan}</b><i>${x.length} ${x.length%10===1&&x.length%100!==11?'promjena':x.length%10>1&&x.length%10<5&&(x.length%100<12||x.length%100>14)?'promjene':'promjena'}</i><small>${pl} riječi dodano${mi?`, ${mi} uklonjeno`:''}${pd?`, predana verzija ${pd}`:''}</small><span class="sastav" aria-hidden="true">${sastav(x).map(([v,b])=>`<u class="k-${v}" style="flex:${b}"></u>`).join('')}</span><small>${sastav(x).map(([v,b])=>`${VR[v][2].toLowerCase()} ${b}`).join(', ')}</small></button></li>`}).join('')}</ul>`;
 else o=ozn.length?`<ul class="popis">${ozn.map(i=>`<li class="${i===N()?'tu':''}"><button class="red" data-na="${red.indexOf(i)}">${S.moje.has(i)||DOG[i].predaja?`<span class="ik">${I(S.moje.has(i)?'Bookmark':'Send')}</span>`:ikona(DOG[i].vrsta)}<b>${oznaka(i)}</b><i>${red.indexOf(i)+1}</i><small>${h(poId[DOG[i].b].mj)}</small></button></li>`).join('')}</ul>`:'<p class="nema">Ovdje još nema oznaka.</p>';
 r.innerHTML=o;const t=r.querySelector('.tu');if(t){const a=t.getBoundingClientRect(),b=r.getBoundingClientRect();if(a.top<b.top+36||a.bottom>b.bottom)r.scrollTop+=a.top-b.top-b.height*.3}
 $('#biljeg').setAttribute('aria-pressed',S.moje.has(N()))
}
const granice=s=>{const x=red.map((d,i)=>DOG[d].s===s?i:-1).filter(i=>i>=0);return[x[0],x[x.length-1]]};
function crtajTraku(){
 const L=red.length,[A,B]=S.zum==='sesija'?granice(E().s):[0,L-1],D=B-A+1,x=i=>(i-A)/D*100,g=x(S.n+S.dio);let o='',z='',i=0;
 while(i<L){const s=DOG[red[i]].s;let j=i;while(j<L&&DOG[red[j]].s===s)j++;const tu=E().s===s,w=x(j)-x(i);
  if(i>=A&&i<=B){const ud=Math.max(0,Math.min(100,(g-x(i))/w*100));
   o+=`<span class="seg${tu?' tu':''}" style="--c:var(--s${s%3});left:${x(i)}%;width:calc(${w}% - 3px)"><i style="width:${ud}%"></i><b>${S.zum==='sesija'?'Sesija ':''}${s+1}</b></span><span class="ime${tu?' tu':''}" style="left:${x(i)}%;width:calc(${w}% - 8px)">${SES[s].dan.replace(' 2026.','')}</span>`}
  z+=`<button class="staza${tu?' tu':''}" data-na="${i}"><span>Sesija ${s+1}, ${SES[s].dan}</span><span><i style="--c:var(--s${s%3});left:${i/L*100}%;width:${(j-i)/L*100}%"></i>${tu?`<em style="left:${(S.n+S.dio)/L*100}%"></em>`:''}</span></button>`;i=j}
 for(let k=A;k<=B;k++){const d=red[k];o+=`<span class="vr k-${DOG[d].vrsta}${vidiVrstu(d)?'':' tiho'}" style="left:${x(k)}%;width:calc(${100/D}% - 1px)"></span>`;if(DOG[d].predaja||S.moje.has(d))o+=`<span class="ozn" style="left:calc(${x(k+1)}% - 2px)"></span>`}
 if(S.petlja){const a=Math.max(A,S.petlja[0]),b=Math.min(B,S.petlja[1]);if(a<=b)o+=`<span class="petlja" style="left:${x(a)}%;width:calc(${x(b+1)-x(a)}% - 3px)"></span>`}
 $('#slika').innerHTML=o+`<span class="glava" style="left:min(${g}%,calc(100% - 3px))"></span>`;
 $('#staze').innerHTML=z;$('#staze').classList.toggle('on',S.staze);
 const r=$('#klizac');r.min=A+1;r.max=B+1;r.value=S.n+1;r.setAttribute('aria-valuetext',`Promjena ${S.n+1} od ${L}, sesija ${E().s+1}, ${VR[E().vrsta][0].toLowerCase()}`);
}
const FAK={drustveni:['Fakultet društvenih znanosti Primjer','Times New Roman',12,1.5,1.15,'"Times New Roman","Liberation Serif",Tinos,Times,serif'],ekonomski:['Ekonomski fakultet Primjer','Arial',11,1.5,1.15,'Arial,"Liberation Sans",Arimo,Helvetica,sans-serif'],tehnicki:['Tehnički fakultet Primjer','Arial',12,1.5,1.15,'Arial,"Liberation Sans",Arimo,Helvetica,sans-serif']};
const opisPisma=()=>{const[,f,p,r]=FAK[S.fak];return `${f} ${p}, prored ${String(r).replace('.',',')}`};
function pismo(){const[,,p,r,j,st]=FAK[S.fak],d=document.documentElement.style;d.setProperty('--ff',st);d.setProperty('--fp',(p*96/72).toFixed(2)+'px');d.setProperty('--lh',(r*j).toFixed(3));d.setProperty('--tz',S.tz)}
const STANJA={ucitavanje:['Učitavam zapis','Tekst rada pojavit će se čim zapis stigne.'],greska:['Zapis se nije učitao','Provjeri vezu i pokušaj ponovo. Rad možeš otvoriti i bez reprodukcije.'],prazno:['Ovdje još nema zapisa','Zapis nastaje dok se rad piše u editoru.']};
function crtajStanje(){const s=STANJA[S.stanje];document.body.classList.toggle('stanje',!!s);if(!s)return;
 $('#par').className='par';$('#par').innerHTML=`<article class="papir cekaj"><div role="${S.stanje==='greska'?'alert':'status'}"><h2>${s[0]}</h2><p>${s[1]}</p>${S.stanje==='greska'?`<button class="ponovno" data-r="stanje">${I('RotateCcw')}Pokušaj ponovo</button>`:''}</div>${S.stanje==='ucitavanje'?`<div class="crte" aria-hidden="true">${[96,100,92,98,54,97,100,88,61].map(w=>`<i style="width:${w}%"></i>`).join('')}</div>`:''}</article>`}
function crtaj(){
 const e=E();pismo();$('#izlaz').innerHTML=I('X')+`<span>${S.iz}</span>`;$('#izlaz').setAttribute('aria-label',S.iz);
 if(S.stanje)return crtajStanje();crtajStanje();
 crtajPapir();crtajTijek();crtajTraku();
 $('#mid').classList.toggle('sam',S.sam);
 $('#opseg').innerHTML=I('FileText')+`<span>${h(imeOpsega())}</span>`;$('#opseg').setAttribute('aria-label','Što se reproducira: '+imeOpsega());
 $('#broj').innerHTML=`Promjena <b>${S.n+1}</b> od ${red.length}`;
 $('#mob').innerHTML=`${ikona(e.vrsta)}<span><b class="k-${e.vrsta}">${VR[e.vrsta][0]}</b><small>${h(poId[e.b].mj)}, ${S.n+1} od ${red.length}</small></span>${I('ChevronUp')}`;
 const ig=$('#igraj');ig.innerHTML=I(S.igra?'Pause':'Play');ig.setAttribute('aria-label',S.igra?'Zaustavi':'Pokreni');
 $('#brz').textContent=S.brz+'×';$('#brz').setAttribute('aria-label',`Brzina ${S.brz} puta`);
 for(const[k,v]of[['uspor',S.uspor],['sam',S.sam],['sesg',S.staze],['petg',!!S.petlja]])$('#'+k).setAttribute('aria-pressed',v);
 $('#prvi').disabled=$('#nat').disabled=S.n===0;$('#nap').disabled=$('#zad').disabled=S.n===red.length-1;
 if(zadnji!==N()||!S.igra){kaMjestu();zadnji=N()}
}
const na=(n,dio=1)=>{S.n=Math.max(0,Math.min(red.length-1,n));S.dio=dio;S.prije=false;crtaj()};

// pokretanje: razmaci ne prikazuju stvarno vrijeme pisanja
let t0=0,ceka=0;
function korak(t){if(!S.igra)return;const dt=Math.min(80,t-(t0||t));t0=t;
 if(ceka>0)ceka-=dt*S.brz;else if(S.dio<1){const e=E(),poz=!!oznaka(N()),ms=Math.max(500,e.nov.length*(S.nacin==='brief'&&!poz?7:18));S.dio=Math.min(1,S.dio+dt*S.brz/ms);crtajPapir();crtajTraku();
  if(S.dio===1){ceka=S.nacin==='steady'?500:oznaka(N())?1600:500;if(S.stani&&oznaka(N())){stop();return}}}
 else if(S.petlja&&S.n>=S.petlja[1])na(S.petlja[0],0);else if(S.n<red.length-1)na(S.n+1,0);else{stop();return}
 requestAnimationFrame(korak)}
const stop=()=>{S.igra=false;crtaj()};
function igraj(){if(S.igra)return stop();const P=S.petlja;if(P&&(S.n<P[0]||S.n>P[1]||S.n===P[1]&&S.dio===1)){S.n=P[0];S.dio=0}else if(S.n===red.length-1&&S.dio===1){S.n=0;S.dio=0}else if(S.dio===1&&S.n<red.length-1){S.n++;S.dio=0}S.igra=true;S.prije=false;t0=0;ceka=0;crtaj();requestAnimationFrame(korak)}

// prozori
const izb=(k,v,l)=>`<div class="izb" role="group" aria-label="${l}">${v.map(([a,t])=>`<button data-post="${k}:${a}" aria-pressed="${String(S[k])===String(a)}">${t}</button>`).join('')}</div>`;
const post=(t,m,d='',c='')=>`<div class="post ${c}"><span>${t}${d?`<small>${d}</small>`:''}</span>${m}</div>`;
let prozor='';
const opisPetlje=()=>S.petlja[0]===S.petlja[1]?`Promjena ${S.petlja[0]+1}`:`Promjene ${S.petlja[0]+1} do ${S.petlja[1]+1}`;
function petlja(a,b){S.petlja=[Math.min(a,b),Math.max(a,b)];na(S.petlja[0],0);$('#dlg').close();igraj()}
const PR={
 postavke:()=>['Postavke',post('Brzina',izb('brz',[[1,'1×'],[2,'2×'],[4,'4×'],[8,'8×']],'Brzina'))+post('Način',izb('nacin',[['smart','Pametno'],['steady','Ravnomjerno'],['brief','Sažeto']],'Način'))+`<label class="post"><span>Zastani na oznakama</span><input type="checkbox" data-stani ${S.stani?'checked':''}></label>`+post('Traka',izb('zum',[['sve','Cijeli zapis'],['sesija','Samo ova sesija']],'Traka'))+post('Ponavljanje dijela','<button class="q" data-w="petlja">Odaberi</button>',S.petlja?opisPetlje():'Isključeno')+post('Sesije',`<button class="q" data-r="staze">${S.staze?'Sakrij':'Prikaži'}</button>`,'Svaka sesija u svom redu','samomob')+post('Izgled','<button class="q" data-w="izgled">Otvori</button>','Tema i veličina teksta')+post('Tipke','<span><kbd>razmak</kbd> <kbd>←</kbd> <kbd>→</kbd> <kbd>/</kbd> <kbd>F</kbd></span>','Pokreni, natrag, naprijed, pretraži, samo tekst','tipke')],
 izgled:()=>['Izgled',post('Tema',izb('tema',[['app','Kao aplikacija'],['light','Svijetla'],['dark','Tamna']],'Tema'))+post('Veličina teksta',izb('tz',[[.9,'Manja'],[1,'Srednja'],[1.15,'Veća']],'Veličina teksta'))+post('Pismo rada',`<span class="pis">${opisPisma()}</span>`,'Prema pravilima fakulteta: '+FAK[S.fak][0])+`<div class="proba"><h3>Samo u prototipu</h3><p>U aplikaciji se pismo uzima iz pravila studentova fakulteta i ovdje se ne bira.</p>${izb('fak',Object.entries(FAK).map(([k,v])=>[k,v[1]+' '+v[2]]),'Primjer fakulteta')}</div>`],
 petlja:()=>{const s=granice(E().s),p=S.petlja,j=(a,b)=>p&&p[0]===a&&p[1]===b,o=[['','Bez ponavljanja',!p],[S.n+','+S.n,'Ova promjena',j(S.n,S.n)],[s.join(),'Sesija '+(E().s+1),j(...s)]];
  return['Ponavljanje dijela',`<ul class="popis">${o.map(([k,t,tu])=>`<li class="${tu?'tu':''}"><button class="red" data-petlja="${k}"><span class="ik">${I(tu?'Check':'RotateCw')}</span><b>${t}</b></button></li>`).join('')}</ul><div class="post"><span>Od promjene do promjene</span><span class="oddo"><input type="number" id="pod" min="1" max="${red.length}" value="${(p?p[0]:S.n)+1}" aria-label="Od promjene"><input type="number" id="pdo" min="1" max="${red.length}" value="${(p?p[1]:Math.min(red.length-1,S.n+3))+1}" aria-label="Do promjene"><button class="q" data-r="oddo">Postavi</button></span></div>`]},
 opseg:()=>['Što se reproducira',`<ul class="popis">${[['sve','Cijeli rad'],...SAMPLE.chapters.map((c,i)=>['p'+i,c.title]),['o'+E().b,'Samo ovaj odlomak']].map(([k,t])=>`<li class="${k===S.opseg?'tu':''}"><button class="red" data-opseg="${k}"><span class="ik">${I(k===S.opseg?'Check':k==='sve'?'FileText':'ListTree')}</span><b>${h(t)}</b>${k[0]==='o'?`<small>${h(poId[E().b].mj)}</small>`:''}</button></li>`).join('')}</ul>`],
 trazi:()=>['Pretraži zapis',`<input type="search" id="upit" aria-label="Pretraži zapis" placeholder="Riječ ili dio rečenice"><div id="nadeno" aria-live="polite"></div>`]};
function otvori(k){if(S.igra)stop();prozor=k;const[t,b]=PR[k]();$('#dlg').innerHTML=`<div class="dh"><h2 id="dn">${t}</h2><button class="q" data-r="zatvori" aria-label="Zatvori prozor">${I('X')}</button></div><div class="db">${b}</div>`;if(!$('#dlg').open)$('#dlg').showModal()}
function trazi(q){q=q.trim().toLowerCase();const f=q.length<2?[]:red.filter(i=>(DOG[i].nov+' '+DOG[i].van).toLowerCase().includes(q));
 $('#nadeno').innerHTML=q.length<2?'':f.length?`<ul class="popis">${f.slice(0,12).map(i=>{const t=DOG[i].nov.toLowerCase().includes(q)?DOG[i].nov:DOG[i].van,p=Math.max(0,t.toLowerCase().indexOf(q)-24);return `<li><button class="red" data-na="${red.indexOf(i)}">${ikona(DOG[i].vrsta)}<b>${h((p?'… ':'')+kratko(t.slice(p),70))}</b><i>${red.indexOf(i)+1}</i><small>${h(poId[DOG[i].b].mj)}</small></button></li>`}).join('')}</ul>`:'<p class="nema">Nema promjena s tim riječima.</p>'}
const tamno=matchMedia('(prefers-color-scheme: dark)');
const tema=()=>document.documentElement.dataset.theme=S.tema==='app'?(tamno.matches?'dark':'light'):S.tema;tamno.addEventListener('change',tema);
const ladica=v=>{$('#tijek').classList.toggle('on',v);$('#mob').setAttribute('aria-expanded',v);if(v){crtajTijek();$('#tabs [aria-selected=true]').focus()}else if(document.activeElement.closest?.('#tijek'))$('#mob').focus()};

$('#app').outerHTML=`<header class="top"><div class="brand"><img src="${LASTA}" alt=""><span>Ductura</span></div><div class="naslov"><h1>Reprodukcija</h1><p>${h(SAMPLE.title)}</p></div>
<nav aria-label="Prikaz"><button class="q" id="uspor" aria-label="Usporedi s predanom verzijom">${I('Columns2')}<span>Usporedi</span></button><button class="q" data-w="trazi" aria-label="Pretraži zapis">${I('Search')}<span>Pretraži</span></button><button class="q" id="sam" aria-label="Samo tekst">${I('Type')}<span>Samo tekst</span></button><button class="q" data-w="izgled" aria-label="Izgled">${I('SunMoon')}<span>Izgled</span></button><button class="q zatvori" id="izlaz"></button></nav></header>
<main class="mid" id="mid"><div class="list" id="list" tabindex="0" role="region" aria-label="Tekst rada"><div id="par"></div></div>
<aside class="tijek" id="tijek" aria-label="Tijek pisanja"><div class="th"><h2>Tijek pisanja</h2><span><button class="q" id="veznica" aria-label="Kopiraj poveznicu na ovu promjenu" title="Kopiraj poveznicu">${I('Link2')}</button><button class="q" id="biljeg" title="Označi" aria-label="Označi ovu promjenu">${I('Bookmark')}</button><button class="q samomob" data-r="ladica" aria-label="Zatvori tijek pisanja">${I('X')}</button></span></div><div class="tabs" id="tabs" role="tablist" aria-label="Tijek pisanja"></div><div class="vrste" id="vrste" role="group" aria-label="Prikaži samo"></div><div class="redci" id="redci" role="tabpanel" tabindex="0"></div></aside></main>
<footer class="dno"><button class="mob" id="mob" aria-expanded="false" aria-controls="tijek"></button>
<div class="kon"><div class="lij"><button class="q" id="opseg" data-w="opseg"></button><span class="broj" id="broj"></span></div>
<div class="sre"><button class="q" id="prvi" aria-label="Na početak">${I('SkipBack')}</button><button class="q" id="nat" aria-label="Prethodna promjena">${I('ChevronLeft')}</button><button class="igraj" id="igraj"></button><button class="q" id="nap" aria-label="Sljedeća promjena">${I('ChevronRight')}</button><button class="q" id="zad" aria-label="Na kraj">${I('SkipForward')}</button></div>
<div class="des"><button class="q sesgumb" id="sesg">${I('List')}<span>Sesije</span></button><button class="q sesgumb" id="petg" data-w="petlja" title="Ponavljanje dijela" aria-label="Ponavljanje dijela">${I('RotateCw')}</button><button class="q brz" id="brz"></button><button class="q" data-w="postavke" aria-label="Postavke">${I('SlidersHorizontal')}</button></div></div>
<div class="traka"><div id="slika" aria-hidden="true"></div><input type="range" id="klizac" min="1" aria-label="Položaj u zapisu"></div><div class="staze" id="staze" role="group" aria-label="Sesije"></div></footer>
<main id="karta" hidden></main><div id="jav" role="status"></div><dialog id="dlg" aria-labelledby="dn"></dialog>`;

// Karta ulaza: gdje se reprodukcija otvara u aplikaciji. Zatvaranje reprodukcije u prototipu vodi ovamo.
const KRAJ=DOG.length-1,prvaU=(b,s)=>DOG.findIndex(d=>d.b===b&&d.s===s);
const ULAZI=[
 ['Student, dok piše',[
  ['Radni prostor, gornja traka','Cijeli rad, zadnja promjena','Natrag na rad',{n:KRAJ}],
  ['Označeni tekst u radu','Samo taj odlomak','Natrag na odlomak',{n:prvaU('g',4),o:'og'}],
  ['Komentar mentora','Odlomak uz koji stoji komentar','Natrag na komentar',{n:prvaU('d',4),o:'od'}],
  ['Povijest rada','Odabrana sesija','Natrag na povijest rada',{n:SES[2].prvi,tab:'sesije'}],
  ['Provjera prije predaje','Cijeli rad, zadnja promjena','Natrag na predaju',{n:KRAJ}]]],
 ['Student, nakon predaje',[
  ['Potvrda predaje','Zapis do predane verzije','Natrag na potvrdu',{do:SES[3].zadnji,n:SES[3].zadnji}],
  ['Predani rad','Zapis do predane verzije ili odabrana sesija','Natrag na predani rad',{do:SES[3].zadnji,n:SES[3].prvi,tab:'sesije'}],
  ['Komentar nastavnika','Odlomak uz koji stoji komentar','Natrag na komentar',{n:prvaU('h',4),o:'oh'},1],
  ['Popis dorade','Usporedba dviju predanih verzija','Natrag na doradu',{n:KRAJ,uspor:true},1]]],
 ['Nastavnik',[
  ['Predani rad','Zapis do predane verzije ili odabrani odlomak','Natrag na predani rad',{do:SES[3].zadnji,n:SES[3].zadnji}],
  ['Pregled rada','Mjesto koje se pregledava','Natrag na pregled',{n:prvaU('s',4)}],
  ['Usporedba verzija','Isto mjesto u usporedbi','Natrag na usporedbu',{n:prvaU('i',4),uspor:true}],
  ['Tijek rada i sažetak','Odabrana sesija','Natrag na tijek rada',{n:SES[4].prvi,tab:'sesije'}],
  ['Praćenje uživo','Zadnja promjena','Natrag na praćenje',{n:KRAJ}]]]];
$('#karta').innerHTML=`<div class="ku"><h1>Gdje se otvara reprodukcija</h1><p class="uv">Svugdje isto ime i ista ikona. Otvara se točno na mjestu s kojeg dolaziš, a zatvaranje te vraća onamo. Odaberi redak i isprobaj.</p>
${ULAZI.map(([t,r],a)=>`<section><h2>${t}</h2><div class="kz" aria-hidden="true"><span>Mjesto u aplikaciji</span><span>Što se otvori</span><span>Zatvaranje</span></div><ul class="popis">${r.map(([m,s,n,,novo],b)=>`<li><button class="ul" data-ulaz="${a},${b}"><b>${I('History')}${m}${novo?'<em>novo</em>':''}</b><span>${s}</span><span>${n}</span></button></li>`).join('')}</ul></section>`).join('')}
<section><h2>Kad zapisa nema</h2><ul class="popis">${[['ucitavanje','Zapis se učitava'],['greska','Zapis se nije učitao'],['prazno','Rad još nema zapisa']].map(([k,t])=>`<li><button class="ul" data-stanje="${k}"><b>${I('History')}${t}</b></button></li>`).join('')}</ul></section></div>`;
const karta=v=>{S.igra=false;document.body.classList.toggle('karta',v);$('#karta').hidden=!v;if(v){$('#dlg').open&&$('#dlg').close();$('#karta').scrollTop=0}};
function postaviOpseg(o){S.opseg=o;S.petlja=null;red=DOG.map((_,i)=>i).filter(i=>i<=S.kraj&&uOpsegu(DOG[i]))}
function udi(u,iz){S.stanje='';S.iz=iz;S.uspor=!!u.uspor;S.sam=false;S.tab=u.tab||'promjene';S.vrste.clear();S.kraj=u.do??KRAJ;postaviOpseg(u.o||'sve');karta(false);ladica(false);na(red.indexOf(u.n));$('#izlaz').focus()}
let javi0;const javi=t=>{$('#jav').textContent=t;$('#jav').classList.add('on');clearTimeout(javi0);javi0=setTimeout(()=>$('#jav').classList.remove('on'),2600)};
async function kopiraj(){const u=new URL(location.href);u.search='?promjena='+(N()+1);try{await navigator.clipboard.writeText(u.href);javi('Poveznica na ovu promjenu je kopirana')}catch{PR.veza=()=>['Poveznica na ovu promjenu',`<input type="text" id="veza" readonly aria-label="Poveznica" value="${h(u.href)}">`];otvori('veza');$('#veza').select()}}

document.addEventListener('click',ev=>{const b=ev.target.closest('button');if(ev.target===$('#dlg'))return $('#dlg').close();if(!b)return;const d=b.dataset;
 if(d.w)return otvori(d.w);
 if(d.ulaz){const[a,b]=d.ulaz.split(','),u=ULAZI[a][1][b];return udi(u[3],u[2])}
 if(d.stanje){S.iz='Natrag na rad';S.stanje=d.stanje;karta(false);return crtaj()}
 if(d.vr){S.vrste.has(d.vr)?S.vrste.delete(d.vr):S.vrste.add(d.vr);crtajTijek();crtajTraku();return $(`[data-vr="${d.vr}"]`).focus()}
 if(d.petlja!==undefined){if(d.petlja)return petlja(...d.petlja.split(',').map(Number));S.petlja=null;crtaj();return $('#dlg').close()}
 if(d.r==='oddo'){const v=q=>Math.max(1,Math.min(red.length,Math.round(+$(q).value)||1))-1;return petlja(v('#pod'),v('#pdo'))}
 if(d.r==='stanje'){S.stanje='';return na(S.n)}
 if(d.na!==undefined){if(S.igra)S.igra=false;na(+d.na);if($('#dlg').open)$('#dlg').close();return}
 if(d.tab){S.tab=d.tab;crtajTijek();$('#t-'+d.tab).focus();return}
 if(d.rijec){S.dio=+d.rijec;S.prije=false;crtajPapir();crtajTraku();return}
 if(d.opseg){const cur=N();S.igra=false;postaviOpseg(d.opseg);$('#dlg').close();return na(Math.max(0,red.findIndex(i=>i>=cur)))}
 if(d.post){const[k,v]=d.post.split(':');S[k]=isNaN(v)?v:+v;tema();const pr=prozor;crtaj();otvori(pr);$(`[data-post="${d.post}"]`).focus();return}
 if(d.r==='prije'){S.prije=!S.prije;crtaj();$('[data-r=prije]')?.focus();return}
 if(d.r==='ponovi'){S.dio=0;S.igra=false;return igrajOvu()}
 if(d.r==='staze'){S.staze=!S.staze;crtaj();return $('#dlg').close()}
 if(d.r==='ladica')return ladica(false);if(d.r==='zatvori')return $('#dlg').close();
 ({igraj,prvi:()=>{S.igra=false;na(0)},nat:()=>{S.igra=false;na(S.n-1)},nap:()=>{S.igra=false;na(S.n+1)},zad:()=>{S.igra=false;na(red.length-1)},
  brz:()=>{S.brz=S.brz===8?1:S.brz*2;crtaj()},sesg:()=>{S.staze=!S.staze;crtaj()},uspor:()=>{S.uspor=!S.uspor;crtaj()},sam:()=>{S.sam=!S.sam;crtaj()},
  biljeg:()=>{const i=N();S.moje.has(i)?S.moje.delete(i):S.moje.add(i);crtaj()},mob:()=>ladica(true),izlaz:()=>karta(true),veznica:kopiraj}[b.id]||(()=>{}))()});
function igrajOvu(){const n=S.n;S.prije=false;let p=0;const ms=Math.max(500,E().nov.length*18)/S.brz;const f=t=>{p=p||t;if(S.n!==n||S.igra)return;S.dio=Math.min(1,(t-p)/ms);crtajPapir();crtajTraku();if(S.dio<1)requestAnimationFrame(f)};requestAnimationFrame(f)}
document.addEventListener('input',e=>{if(e.target.id==='klizac'){S.igra=false;na(e.target.value-1)}if(e.target.id==='upit')trazi(e.target.value);if('stani'in e.target.dataset)S.stani=e.target.checked});
document.addEventListener('keydown',e=>{if($('#dlg').open||S.stanje||!$('#karta').hidden||e.ctrlKey||e.metaKey||e.altKey)return;const T=e.target,k=e.key;
 if(T.closest?.('[role=tablist]')&&/^Arrow(Left|Right)$/.test(k)){const v=['promjene','rijeci','sesije','oznake'];S.tab=v[(v.indexOf(S.tab)+(k==='ArrowRight'?1:3))%4];crtajTijek();$('#t-'+S.tab).focus();return e.preventDefault()}
 if(k==='Escape'&&$('#tijek').classList.contains('on'))return ladica(false);
 if(k==='Escape'&&S.sam){S.sam=false;return crtaj()}
 if(k==='/'){e.preventDefault();return otvori('trazi')}
 if(k.toLowerCase()==='f'){S.sam=!S.sam;return crtaj()}
 if(k.toLowerCase()==='b')return $('#biljeg').click();
 if(T.id==='klizac')return;
 if(k==='ArrowLeft'){S.igra=false;na(S.n-1);e.preventDefault()}
 if(k==='ArrowRight'){S.igra=false;na(S.n+1);e.preventDefault()}
 if(k===' '&&!T.closest('button')){e.preventDefault();igraj()}});
tema();na(Math.max(0,(+U.get('promjena')||1)-1));if(U.has('ulazi'))karta(true);
