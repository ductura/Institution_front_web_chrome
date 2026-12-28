import {RailArt, type RailIconName} from "@ductura/ui";
import type {ReactNode} from "react";

const shared:Record<string,RailIconName>={
  "Ikone":"more","Stakleni prozori":"layers","Sadržaj kartica":"tasks",
  "Pristupačnost":"a11y","Obavijesti":"bell","Radni prostori":"workspace",
  "Pametne teme":"theme","Pametne radnje":"fast","Moj račun":"person",
  "Natrag":"back","Uvećanje prikaza":"search","Zaključavanje izgleda":"key",
  "Vlastiti stil":"highlight","Povijest izgleda":"hourglass"
};
const violet="#7d6ee8",purple="#4a3fb5",mint="#3fb39a",green="#1d7466",
  rose="#ec7070",red="#b23a4c",gold="#e0a043",brown="#9a5b22";
const shapes:Record<string,ReactNode>={
  "Pozadina":<><rect x="2" y="4" width="20" height="16" rx="3" fill={violet}/><circle cx="16" cy="9" r="2" fill="white"/><path d="m2 16 6-7 6 7 3-3 5 4q0 3-3 3H5q-3 0-3-3Z" fill={purple}/></>,
  "Boje i akcenti":<><path d="M12 2C-1 2-1 21 11 22c5 0-1-7 5-7 9 0 7-13-4-13" fill={rose}/><circle cx="7" cy="10" r="2" fill={red}/><circle cx="12" cy="6.8" r="2" fill="white"/><circle cx="17" cy="9" r="2" fill={red}/></>,
  "Tipografija":<><rect x="3" y="3" width="18" height="18" rx="4" fill={mint}/><path fill={green} d="M6 6h12v4h-2V8h-3v8h2v2H9v-2h2V8H8v2H6Z"/><path stroke="white" strokeWidth="1.5" d="M6 6h12"/></>,
  "Animacije":<><circle cx="12" cy="12" r="10" fill={gold}/><path d="M10 7v11l8-5.5Z" fill={brown}/><path d="M9 6v11l8-5.5Z" fill="white"/></>,
  "Raspored":<><rect x="2" y="3" width="20" height="18" rx="3" fill={violet}/><rect x="4" y="5" width="6" height="14" rx="1.5" fill={purple}/><path stroke="white" strokeWidth="2" strokeLinecap="round" d="M13 8h5m-5 4h4"/></>,
  "Uredi element":<><path d="m3 21 2-7L16 3q2-2 5 1t0 4L10 19Z" fill={mint}/><path d="m3 21 2-7 5 5ZM14 5l2-2 6 6-2 2Z" fill={green}/></>,
  "Razmaci i oblik":<><rect x="2" y="4" width="7" height="16" rx="3" fill={red}/><rect x="12" y="4" width="10" height="16" rx="3" fill={rose}/></>,
  "Widgeti i prozori":<><rect x="2" y="3" width="16" height="13" rx="3" fill={green}/><rect x="7" y="8" width="15" height="13" rx="3" fill={mint}/><path d="M10 12h9" stroke="white" strokeWidth="2" strokeLinecap="round"/></>,
  "Fokus":<><circle cx="12" cy="12" r="10" fill={rose}/><circle cx="12" cy="12" r="6" fill={red}/><circle cx="12" cy="12" r="2.5" fill="white"/></>,
  "Izgled po zaslonu":<><path d="M10 15h4v4h4v2H6v-2h4Z" fill={purple}/><rect x="2" y="3" width="20" height="14" rx="3" fill={violet}/><path stroke="white" strokeWidth="2" d="M10 14h4"/></>,
  "Sinkronizacija":<><path d="M2 12a10 10 0 0 1 17-7l3-3v9h-9l3-3a6 6 0 0 0-10 4Z" fill={mint}/><path d="M22 12a10 10 0 0 1-17 7l-3 3v-9h9l-3 3a6 6 0 0 0 10-4Z" fill={green}/></>
};
export function AppearanceIcon({title,fallback}:{title:string;fallback?:string}){
  const name=shared[title];
  if(name)return <RailArt name={name}/>;
  return <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {shapes[title]??<path d={fallback} stroke="currentColor" fill="none"/>}
  </svg>;
}
