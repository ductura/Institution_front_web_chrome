"use client";
import { CloseButton } from "@ductura/ui";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import "./appearance-guide.css";

const notes:Record<string,string>={
  "Vlastiti stil":"Učitaj sliku s uređaja i namjesti zatamnjenje podloge. Dodaj datoteku fonta za vlastito pismo. Odaberi boju za svaku ulogu teksta ili naglaska zasebno. Datoteke ostaju u pregledniku.",
  "Widgeti i prozori":"Uključi sat, kalendar, bilješke, statistiku ili odbrojavanje. Povuci naslov prozora ili pomakni prozor strelicama. Označi U grupi uz više prozora za zajedničko pomicanje.",
  "Pametne radnje":"U pravilima odaberi vrijeme, uređaj i aktivnost te dodaj pravilo. U brzini prikaza odaberi automatsku optimizaciju. Odaberi što otvara desni klik na stranici. Pokreni snimanje, otvori željene kategorije pa zaustavi snimanje i ponovi slijed.",
  "Zaključavanje izgleda":"Zaključaj kontrole da slučajno ne promijeniš izgled. Za ponovne izmjene odaberi Otključaj izgled. Automatska pravila ostaju aktivna.",
  "Stil i tema":"Odaberi stil prikaza i pogledaj kako se mijenjaju razmaci i oblik sučelja. Klikni Svijetla, Tamna ili Sistemska. Sistemska prati uređaj. Prelazak mišem ne mijenja temu. Ustanova može zaključati izbor.",
  "Moji izgledi":"Klikni naziv aktivnog izgleda. Prije isprobavanja napravi novi izgled. U tom prozoru možeš preimenovati, označiti više izgleda, otvoriti galeriju ili prenijeti izgled datotekom i kodom.",
  "Galerija i dijeljenje":"Otvori naziv izgleda pa galeriju. Pregledaj predložak i spremi kopiju za uređivanje. Za prijenos drugoj osobi izradi kod u dijelu za dijeljenje. Kod primi u istoj temi.",
  "Usporedba i izmjene":"Nakon promjene klikni Usporedi i pomakni granicu između starog i novog prikaza. Gotovo zatvara usporedbu. Poništi vraća prethodnu promjenu, a Ponovi je primjenjuje ponovno.",
  "Prikaz postavki":"Po kategorijama otvara jednu skupinu odjednom. Sve zajedno prikazuje sve kontrole u nizu. U pretragu ispod upiši pojam poput „prored” ili „bilješke”.",
  "Favoriti i prečaci":"Otvori popis ispod i označi postavke koje želiš pri vrhu. Za brzi pristup dodijeli slobodnu kombinaciju tipki. Isprobaj je izvan polja za unos.",
  "Pozadina":"Odaberi podlogu, primjerice Grafit. Prijelaz mijenja razliku između tonova, a tekstura vidljivost uzorka. Na računalu prijeđi mišem za pregled, klikni za odabir.",
  "Boje i akcenti":"Odaberi paletu pa prilagodi naglasak. Na odabranim gumbima i klizačima provjeri razlikuje li se aktivna opcija od ostalih.",
  "Tipografija":"Odaberi font. Zatim prilagodi veličinu i debljinu slova. Za duže tekstove povećaj prored, a za zbijena slova njihov razmak.",
  "Ikone":"Odaberi ikonu u popisu ili izravno na zaslonu. Klikni označenu ikonu, pregledaj zamjene i prilagodi liniju, veličinu ili boju. Gotovo te vraća na odabir.",
  "Stakleni prozori":"Povećaj prozirnost da vidiš više pozadine kroz prozor. Povećaj zamućenje da ublažiš detalje iza teksta. Ako je tekst teško čitati, smanji prozirnost.",
  "Animacije":"Izaberi što se animira, primjerice otvaranje dijaloga. Pokreni pregled na stranici pa prilagodi efekt i brzinu. Ako nema pokreta, provjeri smanjene animacije u sustavu i dodatnim postavkama.",
  "Raspored":"Odaberi uređaj za koji uređuješ raspored. Na Mojim zadacima uključi Interaktivnu mrežu pa Uredi na stranici. Na drugim zaslonima uređuješ samo prepoznate grupe. Dostupne radnje ovise o stranici.",
  "Predlošci rasporeda":"Na Mojim zadacima u klasičnom prikazu biraš što ide prvo – Rokovi, Zadaci ili Plan. U uređivanju mreže biraš Jedan stupac, Dva stupca ili Široki pregled. Predložak se primjenjuje klikom.",
  "Vodilice i veličina":"U mreži povuci točkice za pomicanje ili desni i donji rub za veličinu. Vodilice se same pojave dok povlačiš i pomažu poravnati rubove. Zaključani blok prvo otključaj.",
  "Uredi element":"Pokreni odabir na zaslonu i klikni označeni element. Promijeni boju, oblik ili razmake. Za isti stil na drugom elementu kopiraj stil, odaberi drugi element i zalijepi ga.",
  "Bilješke":"Pokreni odabir elementa, označi dio stranice i otvori bilješke. Klikni Dodaj bilješku i upiši što želiš zapamtiti. Bilješke se ne uključuju u kod za dijeljenje izgleda.",
  "Sadržaj kartica":"Odaberi podatke koje želiš vidjeti na karticama. Ikona oka pokazuje gdje se podatak nalazi. Obvezne radnje i važna upozorenja ostaju dostupni.",
  "Razmaci i oblik":"Prilagodi gustoću za više ili manje prostora među stavkama. Zatim promijeni zaobljenost, obrube i sjene te usporedi rubove kartica.",
  "Uvećanje prikaza":"Pritisni plus ili minus za promjenu veličine cijelog sučelja. Vrati 100 % za početnu veličinu. Ako želiš povećati samo slova, otvori Tipografiju.",
  "Pristupačnost":"Pokreni provjeru čitljivosti. Odaberi nalaz da vidiš problematični element, pa po želji primijeni prijedlog za kontrast, poveznice ili gumbe.",
  "Obavijesti":"Odaberi stil i veličinu obavijesti. Provjeri čitljivost poruke na svojoj pozadini. Ovdje uređuješ izgled obavijesti.",
  "Fokus":"Odaberi način rada i trajanje pa pokreni fokus. Prati preostalo vrijeme na pokazatelju. Po završetku se vraća prethodni prikaz.",
  "Radni prostori":"Odaberi predložak za čitanje ili pisanje, daj mu ime i stvori zaseban izgled. Poslije ga možeš mijenjati ili odabrati iz Mojih izgleda.",
  "Izgled po zaslonu":"Poveži spremljeni izgled s trenutnom stranicom. Pri sljedećem dolasku primijenit će se automatski. Ukloni vezu za povratak na zajednički izgled.",
  "Pametne teme":"Namjesti kada počinju svijetla i tamna tema pa uključi raspored. Ako želiš stalno tamnu temu, isključi raspored i odaberi Tamna.",
  "Povijest izgleda":"Odaberi raniju verziju i usporedi je sa sadašnjom. Vrati je tek kad odlučiš da želiš ponovno koristiti te postavke.",
  "Moj račun":"U prijavljenoj aplikaciji pregledaj postavke računa prije prijenosa. U privatnom pregledu za prijenos koristi datoteku iz Mojih izgleda.",
  "Sinkronizacija":"U prijavljenoj aplikaciji provjeri status prije promjene uređaja. Ako se lokalna i spremljena verzija razlikuju, pregledaj ih prije izbora. Privatni pregled nema pristup tvom Ductura računu.",
  "Dodatne postavke":"Odaberi kako klizač putuje između tema. Smanji pokret ili prozirnost i odaberi želiš li potvrdu prije vraćanja izgleda. Uključi „Prikaži Kako se koristi?” ako želiš pomoć uz svaku kategoriju.",
  "Vrati zadani izgled":"Prije vraćanja provjeri je li uključeno pitanje za potvrdu. U dijalogu možeš sačuvati izmjene kao novi izgled ili odabrati što zadržati. Bez potvrde gumb odmah vraća zadane postavke."
};
const anchors:Record<string,string>={"Stil i tema":".modes","Moji izgledi":".savedLooks","Galerija i dijeljenje":".savedLooks","Usporedba i izmjene":".changeTools","Prikaz postavki":".settingsLayout","Favoriti i prečaci":".sectionShortcuts","Dodatne postavke":".extraAppearance","Vrati zadani izgled":".reset"};
export function topics(titles:string[],full:boolean){
  return [...["Stil i tema"],...(full?["Moji izgledi","Galerija i dijeljenje","Usporedba i izmjene"]:[]),"Prikaz postavki","Favoriti i prečaci",
    ...titles.flatMap(t=>t==="Raspored"&&full?[t,"Predlošci rasporeda","Vodilice i veličina"]:t==="Uredi element"?[t,"Bilješke"]:[t]),"Dodatne postavke","Vrati zadani izgled"];
}
export function launchGuide(){
  const start=()=>{
    const button=document.querySelector<HTMLButtonElement>(".appearancePanel .guideStart");
    if(button)button.click();
    return !!button;
  };
  window.dispatchEvent(new Event("ductura:appearance"));
  if(start())return;
  const observer=new MutationObserver(()=>{if(start())observer.disconnect();});
  observer.observe(document.body,{childList:true,subtree:true});
  window.setTimeout(()=>observer.disconnect(),2000);
}
export function AppearanceGuide({titles,full,pick,all}:{titles:string[];full:boolean;pick:(title:string)=>void;all:boolean}){
  const button=useRef<HTMLButtonElement>(null);
  const [part,step]=useState(0);
  const [playing,play]=useState(false);
  const [seconds,speed]=useState(8);
  const [acted,ack]=useState(false);
  const [index,set]=useState(-1);
  const [host,mount]=useState<HTMLElement>();
  const list=topics(titles,full);
  const title=list[index]??"";
  const parts=(notes[title]??"Isprobaj dostupne opcije ispod.").split(/(?<=\.) (?=[A-ZČŠĐŽĆ])/);
  const lastPart=part===parts.length-1;
  const end=index===list.length-1&&lastPart;
  const progressKey=full?"ductura.guide.page":"ductura.guide.editor";
  const [lastStep,saveStep]=useState(()=>{
    try{return Number(sessionStorage.getItem(progressKey+".part"))||0;}catch{return 0;}
  });
  const [last,remember]=useState(()=>{
    try{return sessionStorage.getItem(progressKey)??"";}catch{return "";}
  });
  useEffect(()=>{
    if(!title)return;
    remember(title);saveStep(part);
    try{sessionStorage.setItem(progressKey,title);sessionStorage.setItem(progressKey+".part",String(part));}catch{ /* The tour works without storage. */ }
  },[title,part,progressKey]);
  useEffect(()=>{
    const panel=button.current?.closest(".appearancePanel");
    function explain(event:Event){
      const topic=(event as CustomEvent<string>).detail;
      const i=list.indexOf(topic);
      if(i>=0)go(i);
    }
    panel?.addEventListener("ductura:explain",explain);
    return ()=>panel?.removeEventListener("ductura:explain",explain);
  },[titles,all]);
  const name=title==="Bilješke"?"Uredi element":["Predlošci rasporeda","Vodilice i veličina"].includes(title)?"Raspored":title;
  function go(i:number,sub=0){
    const t=list[i]??"";
    const count=(notes[t]??"").split(/(?<=\.) (?=[A-ZČŠĐŽĆ])/).length;
    step(Number.isInteger(sub)&&sub>=0&&sub<count?sub:0);ack(false);
    const category=t==="Bilješke"?"Uredi element":["Predlošci rasporeda","Vodilice i veličina"].includes(t)?"Raspored":t;
    pick(all||anchors[t]||category==="Animacije"?"":category);
    set(i);
  }
  useLayoutEffect(()=>{
    const panel=button.current?.closest<HTMLElement>(".appearancePanel");
    if(!panel||!title)return;
    const motion=panel.querySelector<HTMLDetailsElement>(".motionCatalogue");
    const section=Array.from(panel.querySelectorAll<HTMLElement>(".sectionLink")).find(el=>el.dataset.section===name);
    const selector=title==="Stil i tema"&&part>0?".themes":title==="Prikaz postavki"&&part===2?".appearanceFinder":anchors[title];
    const target=(selector?panel.querySelector<HTMLElement>(selector):name==="Animacije"?motion:section?.parentElement)??button.current!;
    const container=document.createElement("div");
    container.className="guideHost";
    target.before(container);
    target.setAttribute("data-guided","");
    const branch=target.closest(".studentBackgroundSlot");
    branch?.setAttribute("data-guide-branch","");
    const subSelectors:Record<string,string[]>={
      "Pozadina":[".liveSelect",".studentBackground label:has(input[type=range])",".studentBackground label:has(input[type=range])"],
      "Tipografija":[".fontSamples",".pageType label:has(input[type=range])"],
      "Vlastiti stil":[".mediaAsset",".mediaAsset",".mediaColor"],
      "Stakleni prozori":[".glassSettings label:has(input[type=range])",".glassSettings label:has(input[type=range])"],
      "Pametne radnje":Array(4).fill(".smartActions details")
    };
    const sel=subSelectors[title]?.[part];
    const controls=sel?Array.from(target.querySelectorAll<HTMLElement>(sel)):[];
    const sub=controls[title==="Pametne radnje"||title==="Stakleni prozori"||title==="Vlastiti stil"&&part===1?part:0];
    const subDetails=sub?.tagName==="DETAILS"?sub as HTMLDetailsElement:null;
    const wasOpen=subDetails?.open;
    if(subDetails)subDetails.open=true;
    sub?.setAttribute("data-guide-control","");
    const stop=()=>play(false);
    const interacted=(e:Event)=>{
      if(e.target instanceof Element&&e.target.closest(".sectionLink")){
        stop();go(-1);return;
      }
      if(!(e.target instanceof Element)||!e.target.closest("button,summary,input,select,textarea"))return;
      stop();
      if(e.type==="change"||e.target.closest("button:enabled,summary"))ack(true);
    };
    target.addEventListener("pointerdown",stop,true);
    target.addEventListener("click",interacted,true);
    target.addEventListener("change",interacted,true);
    document.addEventListener("visibilitychange",stop);
    const details=target.tagName==="DETAILS"?target as HTMLDetailsElement:null;
    const opened=details?.open;
    if(details)details.open=true;
    if(motion&&motion!==details&&!all)motion.open=false;
    mount(container);
    const frame=requestAnimationFrame(()=>{
      container.querySelector<HTMLElement>(".guideCard")?.focus({preventScroll:true});
      container.scrollIntoView?.({block:"start"});
    });
    return ()=>{
      cancelAnimationFrame(frame);
      if(details)details.open=!!opened;
      target.removeEventListener("pointerdown",stop,true);
      target.removeEventListener("click",interacted,true);
      target.removeEventListener("change",interacted,true);
      document.removeEventListener("visibilitychange",stop);
      sub?.removeAttribute("data-guide-control");
      if(subDetails)subDetails.open=!!wasOpen;
      branch?.removeAttribute("data-guide-branch");
      target.removeAttribute("data-guided");
      container.remove();
    };
  },[title,name,all,part]);
  useEffect(()=>{
    if(!title)return;
    function escape(e:KeyboardEvent){
      if(e.key==="Escape"&&!document.querySelector("dialog[open]")){
        e.preventDefault();e.stopPropagation();finish();
      }
    }
    document.addEventListener("keydown",escape,true);
    return ()=>document.removeEventListener("keydown",escape,true);
  },[title]);
  function forward(){
    if(!lastPart)go(index,part+1);
    else if(!end)go(index+1);
    else{
      remember("");
      try{sessionStorage.removeItem(progressKey);sessionStorage.removeItem(progressKey+".part");}catch{ /* Optional. */ }
      finish();
    }
  }
  useEffect(()=>{
    if(!playing||!title)return;
    const timer=window.setTimeout(()=>{
      if(end||document.hidden||document.querySelector("dialog[open]"))play(false);
      else forward();
    },seconds*1000);
    return ()=>window.clearTimeout(timer);
  },[playing,seconds,title,part]);
  function finish(){play(false);go(-1);requestAnimationFrame(()=>button.current?.focus());}
  const pending=list.includes(last)&&(list.indexOf(last)>0||lastStep>0);
  return <>
    <div className="guideEntry" hidden={!!title}>
    <button type="button" className="guideStart" ref={button} hidden={!!title} onClick={()=>go(0)}><svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" fill="none" strokeWidth="1.6"><path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/></svg>Vodič kroz izgled</button>
    {!title&&pending&&<button type="button" className="resumeGuide" title={"Nastavi – "+last} aria-label={"Nastavi vodič – "+last} onClick={()=>go(list.indexOf(last),lastStep)}>Nastavi</button>}
    </div>
    {title&&host&&createPortal(<section tabIndex={-1} className="guideCard" aria-label="Vodič kroz izgled">
      <div className="guideBar"><strong>Vodič <span>{String(index+1).padStart(2,"0")} / {list.length}</span></strong>
        <small role="status">{acted?"✓ Isprobano":(part+1)+" od "+parts.length}</small>
        <CloseButton type="button" onClick={finish} aria-label="Zatvori vodič" /></div>
      <div className="guideTitle"><select aria-label="Odaberi temu vodiča" value={index} onChange={e=>{play(false);go(Number(e.target.value));}}>
        {list.map((item,i)=><option key={item} value={i}>{item}</option>)}
      </select><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m3 6 5 5 5-5"/></svg></div>
      <p aria-live="polite">{parts[part]}</p>
      <div className="guideTrack" aria-label="Podkoraci">{parts.map((text,i)=><button type="button" key={i} aria-label={"Podkorak "+(i+1)} title={text} aria-current={i===part?"step":undefined} onClick={()=>{play(false);go(index,i);}}/>)}</div>
      <div className="guideControls"><div className="guidePlayback">
        <button type="button" aria-pressed={playing} onClick={()=>play(!playing)}><svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d={playing?"M3 2h3v12H3zM10 2h3v12h-3z":"M4 2v12l10-6z"}/></svg>{playing?"Pauza":"Automatski"}</button>
        <select aria-label="Trajanje podkoraka" value={seconds} onChange={e=>speed(Number(e.target.value))}>
          {[5,8,12,20].map(n=><option key={n} value={n}>{n} s</option>)}
        </select>

      </div>
      <div className="guideNav"><button type="button" aria-label="Natrag" disabled={!index&&!part} onClick={()=>{
        play(false);
        if(part)go(index,part-1);
        else go(index-1,(notes[list[index-1]!]??"").split(/(?<=\.) (?=[A-ZČŠĐŽĆ])/).length-1);
      }}><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M17 10H3m6-6-6 6 6 6"/></svg></button>
      <button type="button" onClick={()=>{play(false);forward();}}>{end?"Završi":"Dalje"}{!end&&<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 10h14m-6-6 6 6-6 6"/></svg>}</button></div></div>
    </section>,host)}
  </>;
}
