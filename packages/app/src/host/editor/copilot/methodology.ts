
import type {DisciplinePack,ManualOverride,MethodologyId} from "./types";
import type {Features} from "./features";
export function detectMethodology(f:Features,packs:DisciplinePack[],override?:ManualOverride):MethodologyId{
 if(override?.methodology)return override.methodology;
 const totals=new Map<MethodologyId,number>();
 for(const p of packs)for(const [m,kws] of Object.entries(p.methodologyKeywords??{}))
  for(const k of kws??[]){let s=0;
   if(f.headings.some(h=>/metod/.test(h.norm)))s+=0; // heading presence alone is not a method
   if(f.bodyNorm.includes(k.stem))s+=k.weight*2;
   if(f.titleNorm.includes(k.stem))s+=k.weight;
   totals.set(m as MethodologyId,(totals.get(m as MethodologyId)??0)+s)}
 const sorted=[...totals.entries()].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1));
 return sorted[0]&&sorted[0][1]>=4?sorted[0][0]:"unknown"}
