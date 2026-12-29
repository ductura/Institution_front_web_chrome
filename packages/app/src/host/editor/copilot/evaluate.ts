import type {CopilotRule,DisciplinePack,MethodologyId,Suggestion,WritingPhase} from "./types";
import type {Features} from "./features";
import {evalPredicate} from "./predicate";
export const FORBIDDEN=["sumnjivo","rizik","anomalija","autenticnost","originalnost","nepravilnost","ai postotak"];
export function workTypeMatches(ruleTypes:string[]|undefined,workType:string|undefined):boolean{
 if(!ruleTypes||ruleTypes.length===0)return true; if(!workType)return false;
 const main=workType.split("/")[0]??workType; return ruleTypes.includes(workType)||ruleTypes.includes(main)}
export function evaluateRules(f:Features,packs:DisciplinePack[],opts:{phase:WritingPhase;methodology:MethodologyId;workType?:string;mutedRuleIds?:string[]}):Suggestion[]{
 const byId=new Map<string,{rule:CopilotRule;pack:DisciplinePack;spec:number}>();
 packs.forEach((pack,i)=>{const spec=pack.discipline?2:pack.area==="general"?0:1;
  for(const rule of pack.rules){const prev=byId.get(rule.id);if(!prev||spec>=prev.spec)byId.set(rule.id,{rule,pack,spec})}});
 const out:Suggestion[]=[];const muted=new Set(opts.mutedRuleIds??[]);
 for(const {rule,pack,spec} of byId.values()){
  if(muted.has(rule.id))continue;
  if(rule.phases&&!rule.phases.includes(opts.phase))continue;
  if(rule.methodologies&&!rule.methodologies.includes(opts.methodology))continue; // unknown methodology must not leak methodology rules into every work
  if(!workTypeMatches(rule.workTypes,opts.workType))continue;
  const text=(rule.titleHr+" "+rule.messageHr+" "+rule.whyHr).toLowerCase();
  if(FORBIDDEN.some(w=>text.includes(w)))continue;
  const hit=evalPredicate(rule.predicate,f); if(!hit.ok||hit.rejected)continue;
  out.push({ruleId:rule.id,ruleVersion:rule.version,packId:pack.packId,packVersion:pack.version,chapterId:hit.chapterId,anchor:hit.blockId?{block:hit.blockId,start:0,end:0}:null,titleHr:rule.titleHr,messageHr:rule.messageHr,whyHr:rule.whyHr,severity:rule.severity,action:rule.action,specificity:spec})}
 return out}
