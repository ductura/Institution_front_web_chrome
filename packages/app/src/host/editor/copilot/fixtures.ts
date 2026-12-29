import type {CopilotInput,DisciplinePack} from "./types";
const kw=(s:string)=>s.split(" ").map(stem=>({stem,weight:2}));
const rule=(id:string,predicate:never,workTypes?:string[])=>({id,version:"1.0.0",kind:"section_required",severity:"recommended" as const,titleHr:"Provjeri strukturu",messageHr:"Dodaj dio koji nedostaje.",whyHr:"Pravilo je aktivirano jer dio nije pronaden u naslovima.",action:"jump",workTypes,predicate});
export const TEST_PACKS:DisciplinePack[]=[
 {packId:"general",version:"1.0.0",area:"general",rules:[rule("general.uvod",{missingSection:"uvod"} as never),rule("general.zakljucak",{missingSection:"zakljucak"} as never),rule("general.tablica",{signal:"table_without_reference"} as never)]},
 {packId:"drustvene",version:"1.0.0",area:"drustvene",keywords:kw("drustv istrazivanj"),rules:[]},
 {packId:"economics",version:"1.0.0",area:"drustvene",discipline:"economics",keywords:kw("bilanc dobit prihod inflac likvidn trzist poslovanj financij"),methodologyKeywords:{survey_quantitative:kw("anket ispitanic")},rules:[rule("eco.razdoblje",{all:[{term:"prihod"},{not:{signal:"has_year"}}]} as never)]},
 {packId:"law",version:"1.0.0",area:"drustvene",discipline:"law",keywords:kw("zakon ustav clanak presud sudsk ugovor tuzb propis"),methodologyKeywords:{legal_analysis:kw("sudsk praks norm")},rules:[rule("law.podnesak",{term:"tuzb"} as never,["pravni_akt"])]},
 {packId:"psychology",version:"1.0.0",area:"drustvene",discipline:"psychology",keywords:kw("hipotez uzorak ispitanic anket skal upitnik varijabl korelaci"),methodologyKeywords:{survey_quantitative:kw("anket ispitanic upitnik")},rules:[]},
 {packId:"mechanical",version:"1.0.0",area:"tehnicke",discipline:"mechanical",keywords:kw("proracun opterecenj naprezanj materijal toleranc konstrukc validac stroj"),methodologyKeywords:{engineering_design:kw("proracun validac zahtjev")},rules:[]},
 {packId:"history",version:"1.0.0",area:"humanisticke",discipline:"history",keywords:kw("stoljec razdoblj arhiv kronolog kralj povelj svjedoc povijest"),rules:[]},
 {packId:"computing",version:"1.0.0",area:"tehnicke",discipline:"computing",keywords:kw("arhitektur algoritam baza api testiranj performans protokol softver"),methodologyKeywords:{software_artifact:kw("arhitektur testiranj api")},rules:[]},
];
const TOPICS:Record<string,string[]> = {
 economics:["Bilanca i dobit poduzeca","Prihod i likvidnost na trzistu","Inflacija i poslovanj banaka","Financij prihod i bilanc"],
 law:["Zakon i ustav u sudsk praksi","Clanak zakona i presud suda","Ugovor i tuzb prema propis","Sudsk praks i zakon o ugovor"],
 psychology:["Hipotez i uzorak ispitanic","Anket skal i upitnik","Varijabl i korelaci u uzorak","Ispitanic hipotez i skal"],
 mechanical:["Proracun opterecenj i naprezanj","Materijal toleranc i konstrukc","Validac stroj i proracun","Naprezanj materijal i opterecenj"],
 history:["Povijest kralj u stoljec","Arhiv kronolog i povelj","Razdoblj svjedoc i arhiv","Kralj povijest i kronolog"],
 computing:["Arhitektur algoritam i baza","Api testiranj i performans","Softver protokol i algoritam","Baza arhitektur i testiranj"],
};
const TYPES=["seminarski","zavrsni_studija/zavrsni","zavrsni_studija/diplomski","zavrsni_studija/doktorski"];
export interface Fixture{input:CopilotInput;expect:string;status:string}
export const FIXTURES:Fixture[]=[];
for(const [disc,titles] of Object.entries(TOPICS)) titles.forEach((title,i)=>{
 FIXTURES.push({expect:disc,status:"confident",input:{title,workType:TYPES[i],targetWords:1000,blocks:[
  {id:"h1",kind:"heading",text:"Uvod",chapterId:"uvod"},
  {id:"p1",kind:"paragraph",text:title+" "+title+" istrazivanje sadrzi podatke i opis.",chapterId:"uvod"},
  {id:"h2",kind:"heading",text:"Metoda",chapterId:"metoda"},
  {id:"p2",kind:"paragraph",text:"Opis postupka i gradiva za "+title.toLowerCase()+".",chapterId:"metoda"},
  {id:"h3",kind:"heading",text:"Zakljucak",chapterId:"zakljucak"},
  {id:"p3",kind:"paragraph",text:"Zavrsne napomene o temi.",chapterId:"zakljucak"}]}})});
const inter:[string,string][]=[["Bilanca prihod i hipotez uzorak ispitanic anket","economics+psychology"],["Zakon presud i povijest kralj arhiv kronolog","law+history"],["Proracun naprezanj materijal i algoritam arhitektur baza","mechanical+computing"]];
inter.forEach(([title,expect],i)=>FIXTURES.push({expect,status:"interdisciplinary",input:{title,workType:"seminarski",blocks:[{id:"h1",kind:"heading",text:"Uvod",chapterId:"uvod"},{id:"p1",kind:"paragraph",text:title+" "+title,chapterId:"uvod"}]}}));
["Vrtlarstvo u proljece","Kuhanje domace juhe","Setnja planinom"].forEach((title,i)=>FIXTURES.push({expect:"",status:"uncertain",input:{title,workType:i===0?"kratki_kolegijski/esej":undefined,blocks:[{id:"p1",kind:"paragraph",text:"Kratak opis bez strucnih pojmova.",chapterId:"uvod"}]}}));
