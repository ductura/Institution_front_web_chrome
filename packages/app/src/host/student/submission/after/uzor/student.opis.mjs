// The student's screen of a submitted work, taken from the accepted prototype's own script
// (ductura/.github @ 35b3386b, prototipovi/editor-student-predano). Only what is listed here differs from it.
const u = "docs/uzori/predani-rad/";
const TIJELO = "stanje stoji na korijenu ovog zaslona, ne na cijeloj stranici aplikacije";
const MJESTO = "odlomke crta naš motor, pa se mjesto traži po njegovoj oznaci";
const OGLEDNO = "ogledni podatak zamijenjen pravim";

export default {
  naziv: "packages/app/src/host/student/submission/after/uzor/student.opis.mjs",
  izlaz: "packages/app/src/host/student/submission/after/uzor/student.js",
  oznake: { datoteka: u + "student.html", sha256: "8c3efaf45c0149209dcd4de687adcd2630b06cf1ac3d449e3f35679066bf930c", od: '<a class="skip"', do: "<noscript>" },
  ikone: { datoteka: u + "icons.js", sha256: "568af1383664fbd5875cea297e18ff00c02e3dc585e52c21ba8fcde4f3fcfc0e", dodaj: ["FileText"] },
  izvori: [
    { datoteka: u + "ui.js", sha256: "9ac92fa13bd85fc73b947c9f59a133ec78470609475711c055a8e87bf4b0d3e2", uzmi: ["esc", "btn", "countWord", "wordDiff"] },
    { datoteka: u + "review.js", sha256: "99b31ab9dfb4ae6ac31c0adb38f6cfccede7102002b002d451ec143d91906a51", uzmi: ["chapterName", "indexOfBlock", "blockName", "anchors", "validAnchor"] },
    { datoteka: u + "model.js", sha256: "68511386fa9503530006e2897f65c08d80458842a614b44b92a23d3b9bb181f0", uzmi: ["changed", "quoted", "escaped"] },
    { datoteka: u + "student.js", sha256: "b1dd6045ef365bd6bf1023a23a49e27f093f04d14a9cf567c61e8368001709ad", uzmi: [
      "I", "B", "IB", "H", "small", "short", "message", "unresolved", "linked", "bar", "cover", "label", "jump", "locateAnchor", "timeoutBack",
      "offerBack", "closestPassage", "bookmark", "goChapter", "positionSide", "syncChapter", "hideAside", "showPanel", "difference", "view", "dlg",
      "paragraph", "remoteLink", "option", "appearance", "search", "found", "results", "perform", "nacrti", "NASLOV", "glavno", "mast", "receiptCard",
      "toc", "commentBox", "osvrtTijelo", "doradaTijelo", "panelBody", "renderSide", "atBlock", "menu", "downloads", "osvjezi"] },
  ],
  naredbe: { perform: ["view", "menu", "bookmark", "resume", "backTo", "mark", "unmark", "exports", "appearance", "set", "size", "normal", "focus",
    "compare", "filterdiff", "jump", "panel", "hideAside", "search", "result", "passage", "filter", "remark", "at", "dismiss", "proof", "text", "shared", "print"] },
  zamjene: [
    { u: "blockName", iz: "' · '", sa: "', odlomak '", razlog: "bez točkice u tekstu sučelja" },
    { u: "bar", iz: "document.body", sa: "root", razlog: TIJELO },
    { u: "bar", iz: "M.words(version)+' riječi<span class=\"fr-ext\">'+chapters.length+' poglavlja</span>'", sa: "(rad.words===null?'':rad.words+' '+countWord(rad.words,'riječ','riječi','riječi')+'<span class=\"fr-ext\">'+chapters.length+' '+countWord(chapters.length,'poglavlje','poglavlja','poglavlja')+'</span>')", razlog: "broj riječi postoji tek kad je rad učitan, a oblik riječi slijedi broj" },
    { u: "cover", iz: "Diplomski rad", sa: "${h(rad.kind)}", razlog: OGLEDNO },
    { u: "cover", iz: "Politička participacija<br class=\"fr-break\"> mladih u digitalnom dobu", sa: "${h(rad.title)}", razlog: OGLEDNO },
    { u: "cover", iz: ">LH<", sa: ">${h(rad.initials)}<", razlog: OGLEDNO },
    { u: "cover", iz: "h(student)", sa: "h(rad.student)", razlog: OGLEDNO },
    { u: "cover", iz: "Fakultet političkih znanosti", sa: "${h(rad.institution)}", razlog: OGLEDNO },
    { u: "label", iz: "(i<6?(i+1)+'. ':'')+chapters[i].title", sa: "h(chapters[i].title)", razlog: "naslov piše student, pa se ispisuje kao tekst; broj je već u naslovu" },
    { u: "locateAnchor", iz: "highlight=a;manuscript();", sa: "highlight=a;if(!article.contains(ports.sheet))manuscript();ports.highlight(a);", razlog: "označava naš motor" },
    { u: "locateAnchor", iz: "$('#para-'+a.block)", sa: "spot(a.block)", razlog: MJESTO },
    { u: "locateAnchor", iz: "highlight=null;el?.classList.remove('targeted');const p=el?.querySelector('[data-p]');if(p&&!getSelection()?.toString())p.innerHTML=markText(a.block)", sa: "highlight=null;ports.highlight(null)", razlog: "označava naš motor" },
    { u: "closestPassage", iz: "all('#material [data-p]')", sa: "passages()", razlog: MJESTO },
    { u: "closestPassage", iz: "first?.dataset.p", sa: "first?.dataset.nodeId", razlog: MJESTO },
    { u: "bookmark", iz: "Oznaka je vidljiva samo tebi na ovom uređaju.", sa: "Oznaku vidiš samo ti, dok je ova stranica otvorena.", razlog: "podaci rada ne spremaju se u preglednik" },
    { u: "goChapter", iz: "$('#part-'+i)", sa: "part(i)", puta: 2, razlog: MJESTO },
    { u: "syncChapter", iz: "all('[data-ch]')", sa: "parts()", puta: 2, razlog: MJESTO },
    { u: "showPanel", iz: "document.body", sa: "root", razlog: TIJELO },
    { u: "difference", iz: "!diffOnly||ids.some(b=>b.id===id)", sa: "(!diffOnly&&id!==c.heading)||ids.some(b=>b.id===id)", razlog: "naslov poglavlja je i odlomak rada, pa bi se ponovio ispod samoga sebe" },
    { u: "difference", iz: "function difference(){", sa: "function difference(){\n if(!rad.texts.has(from)||!rad.texts.has(version))return comparing();", razlog: "ranija se verzija dohvaća tek kad je student zatraži" },
    { u: "perform", iz: ",pick=n=>d.notes.find(z=>z.id===n)", sa: "", razlog: "student nema bilješke nastavnika" },
    { u: "perform", iz: "$('#para-'+k)", sa: "spot(k)", razlog: MJESTO },
    { u: "perform", iz: "$('#para-'+here)", sa: "spot(here)", razlog: MJESTO },
    { u: "perform", iz: "document.body", sa: "root", razlog: TIJELO },
    { u: "perform", iz: "x.id===i", sa: "x.id===k", razlog: "oznaka komentara nije broj" },
    { u: "perform", iz: "download(a==='shared'?'review':a)", sa: "tell(ports.download(a==='shared'?'review':a))", razlog: "potvrdu izdaje poslužitelj" },
    { u: "perform", iz: "print()", sa: "{popup.close();ports.print()}", razlog: "ispisuje se pravi rad s tablicama i slikama" },
    { u: "mast", iz: "<img width=\"34\" height=\"31\" alt=\"\" src=\"../swallow.svg\">", sa: "'+ports.mark+'", razlog: "naš logo" },
    { u: "receiptCard", iz: "${OPIS[STANJE]}", sa: "${h(rad.about)}", razlog: OGLEDNO },
    { u: "receiptCard", iz: "[version-2,version-1,version].map((n,j)=>", sa: "rad.versions.slice(-3).map(({v:n,short:kratko})=>", razlog: "prikazuju se samo stvarno predane verzije" },
    { u: "receiptCard", iz: "h(shortDates[n-1])", sa: "h(kratko)", razlog: OGLEDNO },
    { u: "receiptCard", iz: "j===2", sa: "n===version", puta: 3, razlog: "prikazuju se samo stvarno predane verzije" },
    { u: "toc", iz: "i===6?", sa: "c.literature?", razlog: OGLEDNO },
    { u: "toc", iz: "${c.title}", sa: "${h(c.title)}", razlog: "naslov piše student, pa se ispisuje kao tekst" },
    { u: "commentBox", iz: "h(teacher)", sa: "h(rad.teacher)", razlog: OGLEDNO },
    { u: "commentBox", iz: "3200", sa: "2000", razlog: "granica ugovora poslužitelja" },
    { u: "osvrtTijelo", iz: "h(teacher)", sa: "h(rad.teacher)", razlog: OGLEDNO },
    { u: "osvrtTijelo", iz: "${kad}", sa: "${h(p.at)}", razlog: OGLEDNO },
    { u: "doradaTijelo", iz: "zaDoradu()", sa: "rad.tasks", razlog: OGLEDNO },
    { u: "doradaTijelo", iz: "Nastavnik traži ${l.length} izmjene. Odaberi stavku i otvorit će se mjesto u radu.", sa: "${rad.unread.has('plan')?'Popis za doradu trenutačno nije moguće učitati.':l.length?`Nastavnik traži ${l.length} ${countWord(l.length,'izmjenu','izmjene','izmjena')}. Odaberi stavku i otvorit će se mjesto u radu.`:'Nastavnik nije izdvojio pojedinačne izmjene. Pogledaj komentare.'}", razlog: "popis može biti prazan ili nedostupan" },
    { u: "doradaTijelo", iz: "'remark:'+c.id", sa: "'zadatak:'+i", razlog: "stavka može doći iz plana, bez komentara" },
    { u: "doradaTijelo", iz: "h(c.task)", sa: "h(c.text)", razlog: OGLEDNO },
    { u: "panelBody", iz: "if(panel==='remarks'){", sa: "if(panel==='remarks'){\n if(rad.unread.has('comments'))return '<div class=\"fr-stack\"><p class=\"fr-fine\" role=\"status\">Komentare trenutačno nije moguće učitati.</p>'+B('osvjezi','Pokušaj ponovno','','secondary')+'</div>';", razlog: "neuspjelo čitanje ne smije izgledati kao da komentara nema" },
    { u: "renderSide", iz: "zaDoradu().length", sa: "rad.tasks.length", razlog: OGLEDNO },
    { u: "renderSide", iz: "version===3?'<a class=\"soft st-link\" href=\"../index.html?prikaz=reprodukcija\">'", sa: "rad.replay?'<a class=\"soft st-link\" href=\"'+h(rad.replay)+'\">'", razlog: OGLEDNO },
    { u: "menu", iz: "version===3?remoteLink('../index.html?prikaz=reprodukcija'", sa: "rad.replay?remoteLink(h(rad.replay)", razlog: OGLEDNO },
  ],
  pocetak: `
/** Runs the prototype's screen in \`root\`; \`ports\` are the text, the saving and the rights of the app. */
export function mountSubmitted(root,rad,ports){
root.innerHTML=MARKUP;
const stop=new AbortController(),on=(where,type,run,more)=>where.addEventListener(type,run,{signal:stop.signal,...more});
const h=v=>esc(v),$=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)],flow=$('#flow'),article=$('#material'),side=$('#rail'),popup=$('#popup'),float=$('#float');
const M={changed:(a,b)=>changed(a,b),quoted:(...a)=>quoted(...a),escaped:s=>escaped(s),timeOf:()=>rad.at,types:{question:'Pitanje za obranu',feedback:'Osvrt uz tekst'}};
let infoTimer,drawerOpener,returnFocus,query='',highlight=null,flashTimer,active=0,mode='read',panel='contents',filter='open',diffOnly=true,prevMark=null;
let version,STANJE,chapters,blocks,from;
const d={place:null,get published(){return rad.conclusion}};
let look=ports.look();
function adopt(next){
 const fresh=version!==next.version||STANJE!==next.state;
 const changed=fresh||rad.about!==next.about;
 rad=next;version=rad.version;STANJE=rad.state;chapters=rad.chapters;blocks=chapters.flatMap((c,section)=>c.blocks.map(([id])=>({id,section})));
 if(fresh){from=rad.versions.at(-2)?.v;panel=STANJE==='dorada'?'fixes':STANJE==='osvrt'?'letter':'contents'}
 return changed
}
const seq=()=>rad.versions.map(x=>x.v),comments=()=>rad.comments;
const block=id=>blocks.find(b=>b.id===id),content=(id,v=version)=>rad.texts.get(v)?.get(id)||'';
const spot=id=>[...ports.sheet.querySelectorAll('[data-node-id]')].find(n=>n.dataset.nodeId===id);
const passages=()=>[...ports.sheet.querySelectorAll('[data-node-id]')].filter(n=>block(n.dataset.nodeId));
const part=i=>mode==='diff'?$('#part-'+i):spot(chapters[i]?.blocks[0]?.[0]);
const parts=()=>mode==='diff'?all('[data-ch]'):chapters.flatMap((_,i)=>{const n=part(i);return n?[{dataset:{ch:i},getBoundingClientRect:()=>n.getBoundingClientRect()}]:[]});
function theme(){ports.applyLook(look)}
function save(local=false){if(local)ports.saveLook(look);return true}
`,
  kraj: `
function manuscript(){
 article.className='fr-sheet';
 article.innerHTML=\`<div class="st-vrh"><div><b>\${NASLOV[STANJE]}</b><span>\${h(M.timeOf(version))}, verzija \${version}</span></div>\${STANJE==='ceka'?'':B('view:receipt','Potvrda predaje','FileCheck2','fr-endmark')}</div>\`+cover()+'<div class="fr-blocks"></div>';
 article.querySelector('.fr-blocks').append(ports.sheet)
}
function comparing(){
 article.className='fr-sheet fr-alt';
 const failed=from!==undefined&&rad.failed.has(from);
 article.innerHTML=\`<div class="fr-eyebrow"><em></em> Poslane verzije</div><h1>Usporedba rada</h1><p class="fr-caption" role="status">\${from===undefined?'Ovo je prva predana verzija, pa nema ranije za usporedbu.':failed?'Raniju verziju trenutačno nije moguće učitati.':'Učitavanje verzije '+from+'…'}</p>\${failed?B('ponovi:'+from,'Pokušaj ponovno','','secondary'):''}\`;
 if(from!==undefined&&!failed)ports.loadVersion(from)
}
function receipt(){
 article.className='fr-sheet fr-alt';
 article.innerHTML=\`<div class="fr-eyebrow"><em></em> Verzija \${version}</div><h1>Potvrda predaje</h1>
 <h2 class="fr-receipt-title">\${h(rad.title)}</h2>
 <div class="fr-details">\${rad.details.map(([name,value])=>H(h(name),h(value))).join('')}\${H('Stanje',I('LockKeyhole',16)+' Zaključana verzija '+version)}</div>
 <div class="fr-row fr-wrap">\${B('proof','Preuzmi potvrdu','FileDown','fr-option')+B('text','Preuzmi rad','Download','fr-option')}</div>
 <section class="fr-records"><h2>Poslane verzije</h2>\${rad.versions.map(({v,at})=>\`<div class="fr-pair"><span>V\${v}, \${h(at)}</span>\${v===version?B('view:read','Čitaj','BookOpen','fr-endmark'):B('compare:'+v,'Usporedi','Columns2','fr-endmark')}</div>\`).join('')}
 <div data-dodatno></div></section>\`;
 article.querySelector('[data-dodatno]').append(ports.extra)
}
async function tell(work){popup.close();const refused=await work;if(refused&&!stop.signal.aborted)message(refused,true)}
async function reply(id){
 const text=nacrti[id]?.trim(),box=()=>root.querySelector('[data-odgovor="'+id+'"]');
 if(!text||box()?.readOnly)return;
 all('[data-odgovor="'+id+'"]').forEach(n=>{n.readOnly=true});
 all('[data-act="salji:'+id+'"]').forEach(n=>{n.disabled=true});
 const refused=await ports.reply(id,text);
 if(stop.signal.aborted)return;
 if(refused){osvjezi(id);return message(refused,true)}
 delete nacrti[id];osvjezi(id);message('Odgovor je poslan.')
}
on(root,'click',e=>{
 const button=e.target.closest('[data-act]');if(!button||!root.contains(button))return;
 const command=button.dataset.act,[a,k]=command.split(':');
 perform(command);
 if(a==='odgovori'){nacrti[k]='';osvjezi(k)}
 if(a==='odustani'){delete nacrti[k];osvjezi(k)}
 if(a==='salji')void reply(k);
 if(a==='osvjezi')ports.refresh();
 if(a==='ponovi')ports.loadVersion(+k);
 if(a==='zadatak'){const t=rad.tasks[+k];if(t)locateAnchor(t.anchor)}
 if(a==='nastavi')dlg('Nastavi pisati','<div class="fr-stack"><p>Otvara se editor s tekstom verzije '+version+' i popisom izmjena uz njega.</p><p class="fr-fine">Predana verzija '+version+' ostaje zaključana. Kad završiš, predaješ novu verziju.</p></div>',B('dismiss','Odustani','','soft')+B('editor','Otvori editor','SquarePen','primary'));
 if(a==='editor'){popup.close();ports.openEditor()}
 // The prototype draws the panel anew, which drops the keyboard's place; it returns to the same button.
 if(!button.isConnected&&(document.activeElement===document.body||!document.activeElement))all('[data-act]').find(n=>n.dataset.act===command&&n.getClientRects().length)?.focus({preventScroll:true})
});
on(root,'input',e=>{
 const id=e.target.dataset?.odgovor;
 if(id){nacrti[id]=e.target.value;e.target.closest('.fr-record').querySelector('[data-act^="salji"]').disabled=!e.target.value.trim()}
 if(e.target.id==='query'){query=e.target.value;results()}
});
on(document,'keydown',e=>{
 if(e.defaultPrevented)return;
 if(popup.open){if(e.key==='Enter'&&e.target.id==='query'&&found.length){e.preventDefault();locateAnchor(found[0])}return}
 if(e.key==='Escape'){if(side.classList.contains('shown'))hideAside();else if(root.classList.contains('fr-full'))perform('focus');return}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search();return}
 // The single keys work only while reading: in the prototype an "f" typed in a reply also switched the view.
 if(e.ctrlKey||e.altKey||e.metaKey||side.classList.contains('shown')||!flow.contains(e.target)||e.target.closest('input,textarea,select'))return;
 if(e.key.toLowerCase()==='f'){e.preventDefault();perform('focus')}
 if(['ArrowRight','ArrowLeft'].includes(e.key)&&mode==='read'&&getSelection().isCollapsed){e.preventDefault();goChapter(Math.min(chapters.length-1,Math.max(0,active+(e.key==='ArrowRight'?1:-1))))}
});
on(popup,'close',()=>{if(!popup.open&&returnFocus?.isConnected)returnFocus.focus({preventScroll:true})});
let frame=0;
on(flow,'scroll',()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;syncChapter()})},{passive:true});
on(window,'resize',()=>{if(!small()){hideAside();if(panel==='info'){panel='contents';renderSide()}}syncChapter()});
adopt(rad);theme();view('read');
return {
 update(next){
  const typing=document.activeElement?.dataset?.odgovor;
  const changed=adopt(next);mast();bar();renderSide();
  if(mode==='diff')difference();else if(mode==='receipt')receipt();else if(changed)manuscript();
  if(typing)side.querySelector('[data-odgovor="'+typing+'"]')?.focus({preventScroll:true})
 },
 destroy(){stop.abort();clearTimeout(infoTimer);clearTimeout(flashTimer);clearTimeout(timeoutBack);cancelAnimationFrame(frame);if(popup.open)popup.close()}
}
}
`,
};
