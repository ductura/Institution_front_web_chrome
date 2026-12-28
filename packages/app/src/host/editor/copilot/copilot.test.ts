import {describe,expect,it} from "vitest";
import {runCopilot} from "./engine";
import {canonicalStringify} from "./canonical";
import {FIXTURES,TEST_PACKS} from "./fixtures";
import {BlockCache} from "./cache";
import {handleRequest} from "./worker";
import {isStale} from "./worker-protocol";
function firstFixture(){const f=FIXTURES[0];if(!f)throw new Error("no fixtures");return f}
describe("copilot core",()=>{
 it("has at least 30 fixtures",()=>{expect(FIXTURES.length).toBeGreaterThanOrEqual(30)});
 it("classifies fixtures",()=>{let ok=0;for(const f of FIXTURES){const o=runCopilot(f.input,TEST_PACKS);
   if(o.detectionStatus===f.status&&(f.status!=="confident"||o.activeDisciplines[0]===f.expect))ok++}
  expect(ok/FIXTURES.length).toBeGreaterThanOrEqual(0.9)});
 it("is byte identical and cache safe",()=>{for(const f of FIXTURES){const a=canonicalStringify(runCopilot(f.input,TEST_PACKS));
   const b=canonicalStringify(runCopilot(f.input,TEST_PACKS,{cache:new BlockCache()}));expect(b).toBe(a)}});
 it("manual override wins",()=>{const o=runCopilot(firstFixture().input,TEST_PACKS,{override:{discipline:"law",lockedByStudent:true}});
  expect(o.detectionStatus).toBe("manual");expect(o.activeDisciplines).toEqual(["law"])});
 it("max 3 suggestions",()=>{for(const f of FIXTURES)expect(runCopilot(f.input,TEST_PACKS).suggestions.length).toBeLessThanOrEqual(3)});
 it("worker protocol and stale",()=>{const r=handleRequest({requestId:2,input:firstFixture().input,packs:TEST_PACKS});
  expect(r.requestId).toBe(2);expect(isStale(1,2)).toBe(true);expect(isStale(2,2)).toBe(false)});
 it("work type filters podnesak rule",()=>{const base={title:"Tuzb i zakon",blocks:[{id:"p",kind:"paragraph" as const,text:"tuzb zakon ustav clanak presud",chapterId:"uvod"}]};
  const a=runCopilot({...base,workType:"pravni_akt/podnesak"},TEST_PACKS);
  const b=runCopilot({...base,workType:"seminarski"},TEST_PACKS);
  expect(a.suggestions.some(s=>s.ruleId==="law.podnesak")).toBe(true);
  expect(b.suggestions.some(s=>s.ruleId==="law.podnesak")).toBe(false)});
});
