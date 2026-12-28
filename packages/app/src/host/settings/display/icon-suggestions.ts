import {glyphs} from "./catalogue-icons";

const normalize=(text:string)=>text.toLocaleLowerCase("hr").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const topics:[RegExp,number[]][]=[
  [/clear|ocisti|izbrisi|zatvori/, [159,102,128,40]],
  [/find|trazi|pretrag|pronadi/, [40,158,159,47,48,100]],
  [/create|novi rad|dodaj|izradi/, [2,4,144,3,137,50]],
  [/sort|poredaj|raspored|redoslijed/, [49,62,63,160,161]],
  [/izgled|tem[aeu]|postavk|palet/, [29,116,126,96,97,160]],
  [/notif|obavijest|zvon|utisaj/, [38,98,101,34,107,104]],
  [/komentar|poruk|razgovor/, [36,106,147,148,139]],
  [/predano|predaj|posalji|potvrdi/, [37,108,46,103,139]],
  [/rok|kalendar|datum|vrijeme/, [151,35,105,157,138,0,2]],
  [/done|zadac|zadat|plan|korak/, [0,78,35,62,103,37]],
  [/rad|pisati|dokument|uredi/, [2,144,3,137,136,161]],
  [/profil|korisnik|racun/, [28,111,25,6,9]],
  [/kolegij|nastav|student/, [1,79,6,19,8]],
  [/natrag|prethod|povrat/, [24,109,128,163]],
];
export function suggestions(key:string,label:string,current?:number){
  const words=normalize(label).split(/[^a-z]+/).filter(w=>w.length>=4);
  const related=topics.filter(([match])=>match.test(normalize(key.split("-")[0]+" "+label))).flatMap(([,rows])=>rows);
  const similar=glyphs.flatMap(([name],i)=>words.some(w=>normalize(name).includes(w.slice(0,5)))?[i]:[]);
  const same=current===undefined?[]:glyphs.flatMap(([name],i)=>name===glyphs[current]?.[0]?[i]:[]);
  return [...new Set([...same,...related,...similar,2,0,1,3,35,38,40,36,46,28,49,29])].filter(i=>!!glyphs[i]).slice(0,12);
}
