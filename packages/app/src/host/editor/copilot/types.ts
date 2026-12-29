
export type ScientificAreaId="general"|"prirodne"|"tehnicke"|"biomedicina"|"biotehnicke"|"drustvene"|"humanisticke"|"umjetnicko"|"interdisciplinarno";
export type PilotDisciplineId="economics"|"law"|"psychology"|"mechanical"|"history"|"computing";
export type MethodologyId="unknown"|"literature_review"|"survey_quantitative"|"qualitative_interview"|"case_study"|"legal_analysis"|"engineering_design"|"software_artifact";
export type WritingPhase="okvir"|"pisanje"|"dorada"|"pred_predaju";
export type WorkTypeId="kratki_kolegijski"|"pravni_akt"|"seminarski"|"zavrsni_studija"|"znanstveni_clanak"|"prakticni"|"prikazni"|"ostalo";
export type BlockKind="heading"|"paragraph"|"quote"|"code"|"bibliography"|"table"|"figure"|"formula"|"list";
export interface CopilotBlock{id:string;kind:BlockKind;text:string;level?:number;chapterId?:string}
export interface CopilotInput{title:string;keywords?:string[];targetWords?:number;currentChapterId?:string;workType?:string;blocks:CopilotBlock[];preSubmissionCheck?:boolean}
export interface ManualOverride{area?:ScientificAreaId;discipline?:PilotDisciplineId;methodology?:MethodologyId;lockedByStudent?:boolean}
export type RulePredicate={all:RulePredicate[]}|{any:RulePredicate[]}|{not:RulePredicate}|{signal:string}|{term:string}|{missingSection:string};
export interface CopilotRule{id:string;version:string;kind:string;severity:"important"|"recommended"|"hint";titleHr:string;messageHr:string;whyHr:string;action:string;phases?:WritingPhase[];methodologies?:MethodologyId[];workTypes?:string[];predicate:RulePredicate}
export interface Keyword{stem:string;weight:number}
export interface DisciplinePack{packId:string;version:string;area:ScientificAreaId;discipline?:PilotDisciplineId;extends?:string;keywords?:Keyword[];methodologyKeywords?:Partial<Record<MethodologyId,Keyword[]>>;rules:CopilotRule[]}
export interface Suggestion{ruleId:string;ruleVersion:string;packId:string;packVersion:string;chapterId:string|null;anchor:{block:string;start:number;end:number}|null;titleHr:string;messageHr:string;whyHr:string;severity:string;action:string;specificity:number}
export interface CopilotOutput{packVersions:Record<string,string>;rulesetHash:string;activeArea:ScientificAreaId|null;activeDisciplines:PilotDisciplineId[];detectionStatus:"confident"|"interdisciplinary"|"uncertain"|"manual";detectionScores:{id:string;score:number}[];methodology:MethodologyId;phase:WritingPhase;suggestions:Suggestion[];hiddenCount:number;configVersion:string}
