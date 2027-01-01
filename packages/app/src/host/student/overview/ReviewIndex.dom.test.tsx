// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { BASE, button, clean, mountNode, press, task, type, uuid } from "../home/task-desk.test-support";
import { ReviewIndex } from "./ReviewIndex";

const request=vi.hoisted(()=>vi.fn());
vi.mock("@/client/api",async original=>({...await original<object>(),createApi:()=>request}));
afterEach(()=>{clean();request.mockReset();});

it("searches all assignments and leaves closed tasks read-only without exposing review text",async()=>{
  const rows=Array.from({length:11},(_,i)=>task(i,"rad",i,i===10?"Čitanje":"Projekt "+i));
  request.mockImplementation(async (op:string,input:{params:{assignmentId:string}})=>{
    const last=input.params.assignmentId===uuid(10);
    return {ok:true,status:200,body:op==="student.peer-review-tasks.get"?
      {state:last?"open":"closed",tasks:[{taskId:"a/b",state:"pending",dueAt:"2099-03-16T10:00:00.000Z"}]}:
      {reviews:last?[{reviewId:"hidden-id",general:"private",submittedAt:"2026-03-15T00:00:00.000Z"}]:[]}};
  });
  const {host}=await mountNode(<div data-task-desk="true"><ReviewIndex base={BASE} rows={rows}/></div>);
  expect(request).not.toHaveBeenCalled();
  await press(button(host,"Moje recenzije"));
  expect(request).toHaveBeenCalledTimes(22);
  expect(host.querySelector("a")?.getAttribute("href")).toContain("/rad/a%2Fb");
  await press(button(host,"Primljene"));
  expect(host.querySelector("a")?.getAttribute("href")).toContain("/primljene");
  expect(host.innerHTML).not.toMatch(/hidden-id|private/);
  const input=host.querySelector<HTMLInputElement>("input")!;
  await type(input,"citanje");
  expect(host.textContent).toContain("Čitanje");
  await press(button(host,"Završene"));
  expect(host.textContent).toContain("Nema rezultata");
  await type(input,"");
  expect(host.textContent).toContain("Zaključeno");
  expect(host.querySelector("a")?.getAttribute("href")).not.toContain("/rad/");
  await press(button(host,"Moji zadaci"));
  expect(host.querySelector("input")).toBeNull();
});
