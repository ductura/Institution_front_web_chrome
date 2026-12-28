import {afterEach,expect,it} from "vitest";
import type {createApi} from "@/client/api";
import {notePagePerson} from "@/client/page-person";
import {stubCall} from "../../shared/api-call-stub";
import {notebookRequest,updatedState} from "./PrivateNotebook";

type Call = ReturnType<typeof createApi>;
const studentId="a".repeat(64), documentId="work";
const ctx={studentId,documentId};
const head={scope:studentId,state:'{"live":{"tools":[1]},"V2":{"a":1}}',revision:4};
afterEach(()=>notePagePerson(null));

it("retains other tools and editions when saving",async()=>{
  notePagePerson(studentId);
  const call=stubCall<Call>(async(id,input)=>{
    expect(id).toBe("student.studio.put");
    expect(input.params).toEqual({documentId});
    const state=updatedState(head.state,"memo");
    expect(input.body).toEqual({...head,state});
    expect(JSON.parse(state)).toEqual({V2:{a:1},live:{tools:[1],privateImportNote:"memo"}});
    return {ok:true,status:200,body:{...head,state,revision:5}};
  });
  expect((await notebookRequest(ctx,{head,note:"memo"},call)).note).toBe("memo");
});

it("does not rebase or retry an outdated edit",async()=>{
  notePagePerson(studentId);
  const call=stubCall<Call>(async()=>({ok:false,status:409}));
  await expect(notebookRequest(ctx,{head,note:"memo"},call)).rejects.toBe(409);
});

it("discards a late reply after an identity change",async()=>{
  notePagePerson(studentId);
  const call=stubCall<Call>(async()=>{
    notePagePerson("b".repeat(64));
    return {ok:true,status:200,body:head};
  });
  await expect(notebookRequest(ctx,undefined,call)).rejects.toBe(401);
});

it("does not overwrite unsupported data or embed media",()=>{
  expect(()=>updatedState('{"live":[]}',"x")).toThrow();
  expect(()=>updatedState('{}',"data:image/png;base64,abc")).toThrow();
  expect(()=>updatedState('{}',"č".repeat(131072))).toThrow();
});
