
import type {CopilotInput,CopilotOutput,DisciplinePack,ManualOverride} from "./types";
export interface CopilotRequest{requestId:number;input:CopilotInput;packs?:DisciplinePack[];override?:ManualOverride;mutedRuleIds?:string[]}
export type CopilotResponse={requestId:number;output:CopilotOutput}|{requestId:number;error:string};
export const isStale=(responseId:number,latestId:number):boolean=>responseId<latestId;
