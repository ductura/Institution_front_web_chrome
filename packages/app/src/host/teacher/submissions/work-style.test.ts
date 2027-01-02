// DOD-E5 (D-332): the style of a submitted work comes from its own route; no answer is ever read as another style.
import { describe, expect, it, vi } from "vitest";

import { citationStyleOf } from "../../editor/citation-styles/catalog";
import { DEFAULT_REFERENCE_STYLE, workStylePort, type WorkStyleCall } from "./work-style";

const answering = (answer: unknown) => vi.fn(async () => answer) as unknown as WorkStyleCall;
const ready = (citationStyle: string) => answering({ ok: true, status: 200, body: { citationStyle }, headers: {} });

describe("workStylePort", () => {
  it("asks the second route for the work and gives its style", async () => {
    const call = ready("apa");
    expect(await workStylePort(call, () => {})("dok-izmisljeni-1")).toEqual({ kind: "ready", style: { style: citationStyleOf("apa"), footnotes: false } });
    expect(call).toHaveBeenCalledWith("teacher.work-citation-style-second.get", { params: { documentId: "dok-izmisljeni-1" }, query: undefined, body: undefined });
  });

  it.each(["harvard", "iso690"])("reads %s for the submitted work", async id => {
    expect(await workStylePort(ready(id), () => {})("d")).toEqual({ kind: "ready", style: { style: citationStyleOf(id), footnotes: false } });
  });

  it("reads the footnote style as numbered notes", async () => {
    expect(await workStylePort(ready("fusnote"), () => {})("d")).toEqual({ kind: "ready", style: { style: { ...DEFAULT_REFERENCE_STYLE.style, yearLetters: false }, footnotes: true } });
  });

  it("fails on a style it does not know, instead of guessing", async () => {
    expect(await workStylePort(ready("mla"), () => {})("d")).toEqual({ kind: "failed" });
  });

  it.each([403, 404, 503])("fails on %i without ending the session", async (status) => {
    const expired = vi.fn();
    expect(await workStylePort(answering({ ok: false, status, code: "x" }), expired)("d")).toEqual({ kind: "failed" });
    expect(expired).not.toHaveBeenCalled();
  });

  it("ends the session on 401 and survives a lost connection", async () => {
    const expired = vi.fn();
    await workStylePort(answering({ ok: false, status: 401, code: "unauthorized" }), expired)("d");
    expect(expired).toHaveBeenCalledOnce();
    const lost = (async () => { throw new TypeError("lost"); }) as unknown as WorkStyleCall;
    expect(await workStylePort(lost, expired)("d")).toEqual({ kind: "failed" });
  });
});
