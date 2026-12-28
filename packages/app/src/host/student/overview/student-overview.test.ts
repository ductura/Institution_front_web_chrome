import { expect, it } from "vitest";
import type { createApi } from "@/client/api";
import { stubCall } from "../../shared/api-call-stub";
import { readReports } from "../../help/MyReports";
import { readMaterials, linkOf } from "./Materials";
import { readRequests } from "./Requests";
import { materialFilePath } from "../courses/weekly-plan/model";

type Call = ReturnType<typeof createApi>;

it("keeps only https or the matching course material path",()=>{
  expect(linkOf("a","b","https://example.org/a")).toBe("https://example.org/a");
  const file=materialFilePath("a","b")!;
  expect(linkOf("a","b",file)).toBe(file);
  expect(linkOf("c","b",file)).toBeNull();
  expect(linkOf("a","b","javascript:alert(1)")).toBeNull();
  expect(linkOf("a","b","https://user@example.org/a")).toBeNull();
});

it("resolves the course name by id",async()=>{
  const call=stubCall<Call>(async id=>({ok:true,status:200,body:id==="student.materials.list.get"?
    {courses:[{courseId:"a",materials:[]}]}:{enrollments:[{courseId:"a",courseName:"Test",academicYear:"2026/2027"}]}}));
  expect((await readMaterials(call)).names.get("a")).toBe("Test, 2026/2027");
});

it("keeps denied reports distinct from no reports",async()=>{
  await expect(readReports(stubCall<Call>(async()=>({ok:false,status:403})))).rejects.toBe(403);
  const own=await readReports(stubCall<Call>(async(id,input)=>{
    expect(id).toBe("support.my-problem-reports.get");
    expect(input.query).toEqual({});
    return {ok:true,status:200,body:{reports:[],truncated:false}};
  }));
  expect(own.reports).toEqual([]);
});

it("marks partial scope when one section fails",async()=>{
  const call=stubCall<Call>(async id=>id==="student.deletion-requests.get"?{ok:false,status:500}:{ok:true,status:200,body:{requests:[]}});
  expect(await readRequests("","",call)).toEqual({partial:true,entries:[]});
});

it("does not combine an expired session with a successful response",async()=>{
  const call=stubCall<Call>(async id=>id==="student.assessment-objections.get"?{ok:false,status:401}:{ok:true,status:200,body:{requests:[]}});
  await expect(readRequests("a","b",call)).rejects.toBe(401);
});

it("reads no objections for tasks without a document",async()=>{
  const seen:string[]=[];
  const call=stubCall<Call>(async id=>{seen.push(id);return {ok:true,status:200,body:{requests:[]}};});
  expect(await readRequests("a","",call)).toEqual({partial:false,entries:[]});
  expect(seen).toEqual(["student.extension-requests-second.get"]);
});

import { reviewCounts } from "./ReviewIndex";

it("keeps review contents and identity out of the overview and flags missing reads",async()=>{
  const call=stubCall<Call>(async (id,input)=>{
    expect(id).toBe("student.peer-reviews-received.get");
    if((input.params as {assignmentId:string}).assignmentId==="b")return {ok:false,status:403,code:"denied"};
    return {ok:true,status:200,body:{reviews:[{general:"private",reviewId:"test"}]}};
  });
  expect(await reviewCounts(["a","b"],true,call)).toEqual({partial:true,counts:new Map([["a",1]])});
});

it("drops all review counts when the session expires",async()=>{
  const call=stubCall<Call>(async()=>({ok:false,status:401,code:"session_expired"}));
  await expect(reviewCounts(["a"],false,call)).rejects.toBe(401);
});
