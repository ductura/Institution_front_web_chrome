// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { effectiveStyle } from "../bibliography/student/styled-entries";
import { stubCall } from "../../shared/api-call-stub";
import { StyleChoice } from "./StyleChoice";
import { displayStyleChoice, readWorkStyle, type WorkStyleCall } from "./use-institution-style";

const WORK = "ogledni-rad-1";
const answers = (family: string | null, confirmed: boolean, id: string | null = null) =>
  vi.fn(stubCall<WorkStyleCall>(async () => ({ ok: true, status: 200, body: { id, family, confirmed } })));
const refuses = (status: number) => vi.fn(stubCall<WorkStyleCall>(async () => ({ ok: false, status })));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { document.body.innerHTML = ""; window.localStorage.clear(); });

describe("readWorkStyle", () => {
  it("shows two faculties with a different style differently, with nothing to choose", async () => {
    const first = effectiveStyle((await readWorkStyle(answers("apa", true, "hr:ogledni-jedan"), WORK, null))!);
    const second = effectiveStyle((await readWorkStyle(answers("ieee", true, "hr:ogledni-dva"), WORK, null))!);
    expect([first.id, second.id]).toEqual(["apa", "ieee"]);
    expect([first.unconfirmed, first.note, second.unconfirmed, second.note]).toEqual([undefined, null, undefined, null]);
  });

  it("keeps a confirmed style whatever was chosen on the device", async () => {
    expect(await readWorkStyle(answers("apa", true), WORK, "ieee")).toMatchObject({ kind: "style", id: "apa" });
  });

  it("applies an unconfirmed family, says so, and lets the choice replace it", async () => {
    const read = (await readWorkStyle(answers("apa", false), WORK, null))!;
    expect(effectiveStyle(read)).toMatchObject({ id: "apa", note: "Stil fakulteta nije potvrđen.", unconfirmed: true });
    expect(await readWorkStyle(answers("apa", false), WORK, "vancouver")).toMatchObject({ id: "vancouver", unconfirmed: true });
  });

  it("does not take FPZG silently when no style is known", async () => {
    const read = (await readWorkStyle(answers(null, false), WORK, null))!;
    expect(read).toEqual({ kind: "unknown" });
    expect(effectiveStyle(read)).toMatchObject({ label: null, note: "Stil fakulteta nije poznat. Prikaz je privremen dok ne odabereš stil.", unconfirmed: true });
  });

  it("leaves a server without the route to the assignment's field, and keeps a failed read a failure", async () => {
    expect(await readWorkStyle(refuses(404), WORK, null)).toBeNull();
    expect(await readWorkStyle(refuses(503), WORK, null)).toEqual({ kind: "error" });
    expect(await readWorkStyle(refuses(0), WORK, null)).toEqual({ kind: "error" });
  });
});

describe("StyleChoice", () => {
  it("keeps the choice on the device for that assignment", async () => {
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(<StyleChoice assignmentId="ogledni-zadatak" value="" />));
    const select = document.querySelector("select")!;
    expect(document.querySelector("label")!.textContent).toBe("Stil za prikaz");
    await act(async () => { select.value = "chicago"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(displayStyleChoice("ogledni-zadatak")).toBe("chicago");
    expect(displayStyleChoice("drugi-zadatak")).toBeNull();
    await act(async () => root.unmount());
  });
});
