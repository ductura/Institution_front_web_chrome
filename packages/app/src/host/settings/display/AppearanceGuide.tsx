"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import "./appearance-guide.css";

const notes:Record<string,string>={
  "Stil i tema":"Odaberi stil pa klikni Svijetla, Tamna ili Sistemska. Sistemska prati uređaj. Prelazak mišem ne mijenja temu. Ustanova može zaključati izbor.",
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
  "Dodatne postavke":"Odaberi kako klizač putuje između tema. Tu možeš smanjiti ili isključiti pokrete i prozirnost te uključiti pitanje prije vraćanja izgleda.",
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
  const [index,set]=useState(-1);
  const [host,mount]=useState<HTMLElement>();
  const list=topics(titles,full);
  const title=list[index]??"";
  const progressKey=full?"ductura.guide.page":"ductura.guide.editor";
  const [last,remember]=useState(()=>{
    try{return sessionStorage.getItem(progressKey)??"";}catch{return "";}
  });
  useEffect(()=>{
    if(!title)return;
    remember(title);
    try{sessionStorage.setItem(progressKey,title);}catch{ /* The tour works without storage. */ }
  },[title,progressKey]);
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
  function go(i:number){
    const t=list[i]??"";
    const category=t==="Bilješke"?"Uredi element":["Predlošci rasporeda","Vodilice i veličina"].includes(t)?"Raspored":t;
    pick(all||anchors[t]||category==="Animacije"?"":category);
    set(i);
  }
  useLayoutEffect(()=>{
    const panel=button.current?.closest<HTMLElement>(".appearancePanel");
    if(!panel||!title)return;
    const motion=panel.querySelector<HTMLDetailsElement>(".motionCatalogue");
    const section=Array.from(panel.querySelectorAll<HTMLElement>(".sectionLink")).find(el=>el.dataset.section===name);
    const target=(anchors[title]?panel.querySelector<HTMLElement>(anchors[title]!):name==="Animacije"?motion:section?.parentElement)??button.current!;
    const container=document.createElement("div");
    container.className="guideHost";
    target.before(container);
    target.setAttribute("data-guided","");
    const details=target.tagName==="DETAILS"?target as HTMLDetailsElement:null;
    const opened=details?.open;
    if(details)details.open=true;
    if(motion&&motion!==details&&!all)motion.open=false;
    mount(container);
    const frame=requestAnimationFrame(()=>{
      container.querySelector("select")?.focus({preventScroll:true});
      container.scrollIntoView?.({block:"start"});
    });
    return ()=>{
      cancelAnimationFrame(frame);
      if(details)details.open=!!opened;
      target.removeAttribute("data-guided");
      container.remove();
    };
  },[title,name,all]);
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
  function finish(){go(-1);requestAnimationFrame(()=>button.current?.focus());}
  return <>
    <button type="button" className="guideStart" ref={button} hidden={!!title} onClick={()=>go(0)}>Vodič kroz izgled <span aria-hidden="true">→</span></button>
    {!title&&list.indexOf(last)>0&&<button type="button" className="resumeGuide" onClick={()=>go(list.indexOf(last))}>Nastavi vodič · {last}</button>}
    {title&&host&&createPortal(<section className="guideCard" aria-label="Vodič kroz izgled">
      <div><strong>Vodič · {index+1} / {list.length}</strong><button type="button" onClick={finish} aria-label="Zatvori vodič">×</button></div>
      <select aria-label="Odaberi temu vodiča" value={index} onChange={e=>go(Number(e.target.value))}>
        {list.map((item,i)=><option key={item} value={i}>{item}</option>)}
      </select>
      <p aria-live="polite">{notes[title]??"Isprobaj dostupne opcije ispod."}</p>
      <div><button type="button" disabled={!index} onClick={()=>go(index-1)}>Natrag</button>
        <button type="button" onClick={()=>{
          if(index<list.length-1){go(index+1);return;}
          remember("");
          try{sessionStorage.removeItem(progressKey);}catch{ /* Optional. */ }
          finish();
        }}>{index===list.length-1?"Završi":"Dalje →"}</button></div>
    </section>,host)}
  </>;
}
