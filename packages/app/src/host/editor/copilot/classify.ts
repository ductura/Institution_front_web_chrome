
import type {DisciplinePack,ManualOverride,PilotDisciplineId,ScientificAreaId} from "./types";
import type {Features} from "./features";
import {compareText} from "./canonical";
export const CLASSIFY_CONFIG={version:"cop2-1",threshold:6,areaThreshold:3,ratio:0.75,capPerTerm:3};
function score(f:Features,pack:DisciplinePack):number{let s=0;
 for(const k of pack.keywords??[]){const stem=k.stem;
  if(f.titleNorm.includes(stem))s+=k.weight*3;
  if(f.headings.some(h=>h.norm.includes(stem)))s+=k.weight*2;
  if(f.abstractNorm.includes(stem))s+=k.weight*1.5;
  const count=f.bodyNorm.split(stem).length-1; s+=Math.min(count,CLASSIFY_CONFIG.capPerTerm)*k.weight;}
 return Math.round(s*1000)/1000}
export interface Classification{status:"confident"|"interdisciplinary"|"uncertain"|"manual";area:ScientificAreaId|null;disciplines:PilotDisciplineId[];scores:{id:string;score:number}[]}
export function classifyDisciplines(f:Features,packs:DisciplinePack[],override?:ManualOverride):Classification{
 if(override?.lockedByStudent&&(override.discipline||override.area)){
  const pack=packs.find(p=>p.discipline===override.discipline);
  return{status:"manual",area:override.area??pack?.area??null,disciplines:override.discipline?[override.discipline]:[],scores:[]}}
 const scored=packs.filter(p=>p.discipline).map(p=>({pack:p,score:score(f,p)})).sort((a,b)=>b.score-a.score||compareText(a.pack.discipline!,b.pack.discipline!));
 const scores=scored.map(x=>({id:x.pack.discipline!,score:x.score}));
 const [top,second]=scored;const T=CLASSIFY_CONFIG.threshold;
 if(!top||top.score<T){
  const areas=packs.filter(p=>!p.discipline&&p.area!=="general").map(p=>({pack:p,score:score(f,p)})).sort((a,b)=>b.score-a.score||compareText(a.pack.area,b.pack.area));
  const area=areas[0]&&areas[0].score>=CLASSIFY_CONFIG.areaThreshold?areas[0].pack.area:null;
  return{status:"uncertain",area,disciplines:[],scores}}
 if(second&&second.score>=T&&second.score>=top.score*CLASSIFY_CONFIG.ratio)
  return{status:"interdisciplinary",area:top.pack.area,disciplines:[top.pack.discipline!,second.pack.discipline!],scores};
 return{status:"confident",area:top.pack.area,disciplines:[top.pack.discipline!],scores}}
