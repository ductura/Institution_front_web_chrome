
import {norm,words} from "./normalize";
import {BlockCache} from "./cache";
import type {CopilotBlock,CopilotInput} from "./types";
export interface BlockFeatures{id:string;kind:string;chapterId:string|null;norm:string;wordCount:number;excluded:boolean;signals:string[]}
export interface Features{title:string;titleNorm:string;headings:{id:string;text:string;norm:string;level:number}[];blocks:BlockFeatures[];totalWords:number;sections:string[];signals:Set<string>;abstractNorm:string;bodyNorm:string}
const EXCLUDED=new Set(["code","quote","bibliography"]);
function blockSignals(b:CopilotBlock,n:string):string[]{const s:string[]=[];
 if(b.kind==="table")s.push("has_table"); if(b.kind==="figure")s.push("has_figure"); if(b.kind==="formula")s.push("has_formula");
 if(/\b\d+(?:[.,]\d+)?\s*(eur|%|kg|g|m|mm|cm|km|s|h|kn)\b/.test(n))s.push("number_with_unit");
 if(/\b\d{4}\b/.test(n))s.push("has_year");
 if(/\([a-z]+,?\s*\d{4}\)/.test(n))s.push("has_citation");
 if(/tablic|sli[kc]/.test(n)&&b.kind==="paragraph")s.push("references_artifact");
 return s}
export function extractFeatures(input:CopilotInput,cache?:BlockCache<BlockFeatures>):Features{
 const blocks:BlockFeatures[]=[];const headings:Features["headings"]=[];let chapter:string|null=null;let total=0;
 for(const b of input.blocks){
  if(b.kind==="heading"){chapter=b.chapterId??b.id;headings.push({id:b.id,text:b.text,norm:norm(b.text),level:b.level??2})}
  const key=cache?.key(b.kind,b.text,"f1");let bf=key?cache?.get(key):undefined;
  if(!bf){const n=norm(b.text);bf={id:b.id,kind:b.kind,chapterId:b.chapterId??chapter,norm:n,wordCount:words(b.text).length,excluded:EXCLUDED.has(b.kind),signals:blockSignals(b,n)};if(key)cache?.set(key,bf)}
  blocks.push({...bf,chapterId:b.chapterId??chapter}); if(!bf.excluded)total+=bf.wordCount;
 }
 const signals=new Set<string>();blocks.forEach(b=>b.signals.forEach(s=>signals.add(s)));
 if(signals.has("has_table")&&!signals.has("references_artifact"))signals.add("table_without_reference");
 const sections=headings.map(h=>h.norm);
 const intro=blocks.filter(b=>!b.excluded&&(b.chapterId&&/uvod|sazetak/.test(norm(b.chapterId)))).map(b=>b.norm).join(" ");
 return{title:input.title,titleNorm:norm(input.title+" "+(input.keywords??[]).join(" ")),headings,blocks,totalWords:total,sections,signals,abstractNorm:intro,bodyNorm:blocks.filter(b=>!b.excluded&&b.kind!=="heading").map(b=>b.norm).join(" ")}}
