import type {CopilotInput,CopilotOutput,DisciplinePack,ManualOverride} from "./types";
import {extractFeatures,type BlockFeatures} from "./features";
import {classifyDisciplines,CLASSIFY_CONFIG} from "./classify";
import {detectMethodology} from "./methodology";
import {detectPhase} from "./phase";
import {evaluateRules} from "./evaluate";
import {rankAndFilter} from "./rank";
import {canonicalStringify,fnv1a} from "./canonical";
import type {BlockCache} from "./cache";
export function runCopilot(input:CopilotInput,packs:DisciplinePack[],opts?:{override?:ManualOverride;mutedRuleIds?:string[];cache?:BlockCache<BlockFeatures>}):CopilotOutput{
 const f=extractFeatures(input,opts?.cache);
 const cls=classifyDisciplines(f,packs,opts?.override);
 const methodology=detectMethodology(f,packs,opts?.override);
 const phase=detectPhase(f,input);
 const active=packs.filter(p=>p.area==="general"||p.area===cls.area||(p.discipline&&cls.disciplines.includes(p.discipline)));
 const all=evaluateRules(f,active,{phase,methodology,workType:input.workType,mutedRuleIds:opts?.mutedRuleIds});
 const {suggestions,allSuggestions,hiddenCount}=rankAndFilter(all,input.currentChapterId);
 const packVersions:Record<string,string>={};active.forEach(p=>packVersions[p.packId]=p.version);
 return{packVersions,rulesetHash:fnv1a(canonicalStringify(packVersions)),activeArea:cls.area,activeDisciplines:cls.disciplines,detectionStatus:cls.status,detectionScores:cls.scores,methodology,phase,suggestions,allSuggestions,hiddenCount,configVersion:CLASSIFY_CONFIG.version}}
