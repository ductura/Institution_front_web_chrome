"use client";
import {useState} from "react";

const aliases:Record<string,string>={
  "Vlastiti stil":"slika datoteka fotografija podloga paleta vlastiti font",
  "Widgeti i prozori":"sat kalendar bilješke statistika odbrojavanje grupa plutajući",
  "Pametne radnje":"pravila automatizacija performanse snimanje desni klik",
  "Zaključavanje izgleda":"zaštita otključaj",
  "Pozadina":"grafit svila tekstura podloga prijelaz boja crna",
  "Boje i akcenti":"paleta naglasak ton",
  "Tipografija":"font pismo slova tekst debljina veličina prored",
  "Stakleni prozori":"prozirnost blur zamućenje dijalog materijal",
  "Raspored":"širina visina premještanje blokovi mreža poravnanje predlošci",
  "Uredi element":"bilješke odabir kopiranje stil obrub",
  "Sadržaj kartica":"rok predmet nastavnik napredak",
  "Razmaci i oblik":"zaobljenost rub gustoća sjena",
  "Pristupačnost":"kontrast čitljivost provjera dodirne površine",
  "Animacije":"kretanje efekti putanja brzina dijalozi",
  "Ikone":"simboli stil linija",
  "Sinkronizacija":"račun sigurnosna kopija bilješke",
  "Uvećanje prikaza":"zoom povećanje",
  "Radni prostori":"predložak čitanje pisanje izlaganje",
  "Povijest izgleda":"prije poslije usporedi vrati poništi",
  "Pametne teme":"zakazivanje vrijeme dan noć"
};
const simple=(text:string)=>text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replaceAll("đ","d");
export function AppearanceFinder({titles,jump}:{titles:string[];jump:(title:string)=>void}){
  const [query,edit]=useState("");
  const q=simple(query.trim());
  const matches=q?titles.filter(title=>q.split(/\s+/).every(word=>simple(title+" "+(aliases[title]??"")).includes(word))):[];
  function go(title:string){edit("");jump(title);}
  return <div className="appearanceFinder">
    <input type="search" aria-label="Pretraži postavke izgleda" placeholder="Pretraži postavke izgleda" value={query} onChange={e=>edit(e.target.value)}
      onKeyDown={e=>{
        if(e.key==="Escape"&&query){e.preventDefault();e.stopPropagation();edit("");}
        if(e.key==="Enter"&&matches[0]){e.preventDefault();go(matches[0]);}
      }}/>
    {q&&<div data-unfold="">{matches.map(name=><button type="button" key={name} onClick={()=>go(name)}>{name}</button>)}
      {!matches.length&&<small role="status">Nema rezultata za upisani pojam.</small>}</div>}
  </div>;
}
