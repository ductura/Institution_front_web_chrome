import { describe, it, expect } from "vitest";
import { book } from "./model";
import { publication } from "../questionnaire/Results";

const row = { assignmentId:"A", assignmentTitle:null, documentId:"D", givenName:null, familyName:null, groupName:null, grade:"pass", points:null, published:false };
const payload = { official:false, grades:[row], anonymousAssignmentIds:[] };
describe("course gradebook", () => {
  it("omits anonymous assignments even if an inconsistent response includes their rows", () => {
    expect(book({...payload, anonymousAssignmentIds:["A"]})).toEqual({rows:[], hidden:true});
  });
  it("keeps an unnamed work unnamed", () => expect(book(payload).rows).toEqual([row]));
  it("rejects official grades and inconsistent points", () => {
    expect(() => book({...payload,official:true})).toThrow();
    expect(() => book({...payload,grades:[{...row,points:{value:6,max:5}}]})).toThrow();
  });
  it("only accepts publication state about this questionnaire", () => {
    expect(publication({id:"A",publishedOn:null},"A")).toBe(false);
    expect(publication({id:"A",publishedOn:"2026-12-17"},"A")).toBe(true);
    expect(() => publication({id:"B",publishedOn:null},"A")).toThrow();
    expect(() => publication({id:"A"},"A")).toThrow();
  });
});
