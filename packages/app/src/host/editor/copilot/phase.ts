
import type {CopilotInput,WritingPhase} from "./types";
import type {Features} from "./features";
export function detectPhase(f:Features,input:CopilotInput):WritingPhase{
 if(input.preSubmissionCheck)return"pred_predaju";
 const hasIntro=f.sections.some(s=>/uvod/.test(s));const hasEnd=f.sections.some(s=>/zakljucak/.test(s));
 const complete=hasIntro&&hasEnd&&f.headings.length>=3;
 if(!input.targetWords)return complete?"dorada":"okvir";
 const r=f.totalWords/input.targetWords;
 if(r>=0.95)return"pred_predaju"; if(r>=0.8&&complete)return"dorada";
 if(r>=0.15)return"pisanje"; return"okvir"}
