import {it,expect} from "vitest";
import {step} from "./ChangeTools";
it("replays snapshots in order without losing redo",()=>{
  const trail={past:["b","a"],now:"c",future:[]};
  const first=step(step(trail,"undo"),"undo");
  expect(first.now).toBe("a");
  expect(step(first,"undo")).toBe(first);
  expect(step(step(first,"redo"),"redo")).toEqual(trail);
});
import {visualKeys} from "./ChangeTools";
it("limits undo to the active owner and excludes personal notes",()=>{
  const keys=visualKeys("user",true);
  expect(keys).toContain("user.light.elements");
  expect(keys).not.toContain("user.elements");
  expect(keys.every(key=>key.startsWith("user.")&&!/note|sync/i.test(key))).toBe(true);
});
