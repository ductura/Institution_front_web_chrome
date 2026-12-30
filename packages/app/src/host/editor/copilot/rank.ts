import type {Suggestion} from "./types";
import {compareText} from "./canonical";
const SEV:Record<string,number>={important:0,recommended:1,hint:2};
export function rankAndFilter(all:Suggestion[],currentChapterId?:string):{suggestions:Suggestion[];allSuggestions:Suggestion[];hiddenCount:number}{
 const seen=new Set<string>();const dedup=all.filter(s=>{const k=s.ruleId+"|"+(s.chapterId??"");if(seen.has(k))return false;seen.add(k);return true});
 dedup.sort((a,b)=>((SEV[a.severity]??1)-(SEV[b.severity]??1))
  ||((b.chapterId===currentChapterId?1:0)-(a.chapterId===currentChapterId?1:0))
  ||(b.specificity-a.specificity)||compareText(a.ruleId,b.ruleId));
 const inChapter=currentChapterId?dedup.filter(s=>s.chapterId===currentChapterId||s.chapterId===null):dedup;
 const chosen=(inChapter.length?inChapter:dedup).slice(0,3);
 return{suggestions:chosen,allSuggestions:dedup,hiddenCount:dedup.length-chosen.length}}
