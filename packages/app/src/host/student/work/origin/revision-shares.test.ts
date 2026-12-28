import {expect,it} from "vitest";
import type {createApi} from "@/client/api";
import {stubCall} from "../../../shared/api-call-stub";
import {sharesOf} from "./RevisionShares";
type Call = ReturnType<typeof createApi>;

it("requests the shown revision and rejects a different one",async()=>{
  const call=stubCall<Call>(async(_,input)=>{
    expect(input.query).toEqual({revision:"7"});
    return {ok:true,status:200,body:{shownRevision:4}};
  });
  await expect(sharesOf("doc",7,call)).rejects.toBe(409);
});

it.each(["none","older_revision","shared_work","unknown_length","mismatch"])("hides percentages for %s",async state=>{
  const call=stubCall<Call>(async()=>({ok:true,status:200,body:{shownRevision:3,state}}));
  expect((await sharesOf("doc",3,call)).measurable).toBe(false);
});

it("accepts partial coverage without renormalising the percentages",async()=>{
  const body={state:"partial",shownRevision:3,revision:3,basisCharacters:20,textCharacters:20,parts:[{kind:"typed",percent:50,characters:10}]};
  const call=stubCall<Call>(async()=>({ok:true,status:200,body}));
  expect(await sharesOf("doc",3,call)).toEqual({data:body,measurable:true});
});
