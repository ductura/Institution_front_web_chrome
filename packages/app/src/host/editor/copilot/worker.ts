
import {runCopilot} from "./engine";
import {BlockCache} from "./cache";
import type {BlockFeatures} from "./features";
import type {CopilotRequest,CopilotResponse} from "./worker-protocol";
import type {DisciplinePack} from "./types";
let packs:DisciplinePack[]=[];const cache=new BlockCache<BlockFeatures>();
export function handleRequest(req:CopilotRequest):CopilotResponse{
 try{if(req.packs)packs=req.packs;
  return{requestId:req.requestId,output:runCopilot(req.input,packs,{override:req.override,mutedRuleIds:req.mutedRuleIds,cache})}}
 catch{return{requestId:req.requestId,error:"copilot_failed"}}}
const scope=globalThis as unknown as {postMessage?:(m:CopilotResponse)=>void;onmessage?:((e:{data:CopilotRequest})=>void)|null;WorkerGlobalScope?:unknown};
if(typeof scope.WorkerGlobalScope!=="undefined"&&scope.postMessage){
 scope.onmessage=(e)=>scope.postMessage!(handleRequest(e.data))}
