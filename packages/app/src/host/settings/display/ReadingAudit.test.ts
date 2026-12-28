import {it,expect} from "vitest";
import {contrastRatio} from "./ReadingAudit";
it("measures opaque contrast and leaves unresolved backgrounds ungraded",()=>{
  expect(contrastRatio("rgb(255, 255, 255)","rgb(0, 0, 0)")).toBe(21);
  expect(contrastRatio("rgb(119, 119, 119)","rgb(255, 255, 255)")).toBeLessThan(4.5);
  expect(contrastRatio("rgba(0, 0, 0, .8)","rgb(255, 255, 255)")).toBeUndefined();
});
