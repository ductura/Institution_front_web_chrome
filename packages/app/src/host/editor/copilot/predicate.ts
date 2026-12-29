
import type {RulePredicate} from "./types";
import type {Features} from "./features";
export interface PredicateHit{ok:boolean;blockId:string|null;chapterId:string|null;rejected?:string}
const MAX_DEPTH=8;
export function evalPredicate(p:RulePredicate,f:Features,depth=0):PredicateHit{
 if(depth>MAX_DEPTH)return{ok:false,blockId:null,chapterId:null,rejected:"too_deep"};
 if("all"in p){let last:PredicateHit={ok:true,blockId:null,chapterId:null};
  for(const c of p.all){const h=evalPredicate(c,f,depth+1);if(h.rejected)return h;if(!h.ok)return h;if(h.blockId)last=h}return last}
 if("any"in p){for(const c of p.any){const h=evalPredicate(c,f,depth+1);if(h.ok)return h}return{ok:false,blockId:null,chapterId:null}}
 if("not"in p){const h=evalPredicate(p.not,f,depth+1);return{ok:!h.ok,blockId:null,chapterId:null,rejected:h.rejected}}
 if("signal"in p){const b=f.blocks.find(x=>x.signals.includes(p.signal));
  return{ok:f.signals.has(p.signal),blockId:b?.id??null,chapterId:b?.chapterId??null}}
 if("term"in p){const b=f.blocks.find(x=>!x.excluded&&x.norm.includes(p.term));
  return{ok:!!b||f.titleNorm.includes(p.term),blockId:b?.id??null,chapterId:b?.chapterId??null}}
 if("missingSection"in p)return{ok:!f.sections.some(s=>s.includes(p.missingSection)),blockId:null,chapterId:null};
 return{ok:false,blockId:null,chapterId:null,rejected:"unknown_operator"}}
