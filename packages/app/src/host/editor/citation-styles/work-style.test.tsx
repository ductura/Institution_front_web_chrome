// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { effectiveStyle } from "../bibliography/student/styled-entries";
import { stubCall } from "../../shared/api-call-stub";
import { StyleRow } from "../sources-mention/LiteratureList";
import { StyleChoice } from "./StyleChoice";
import { chooseWorkStyle, liveInstitutionStyle, noteWorkDocument, readWorkStyle, type ChooseStyleCall, type WorkStyleCall } from "./use-institution-style";

// The field of the assignment says one style and the work another, as a fake server did in the browser specs.
const server = vi.hoisted(() => ({ work: "apa", id: null as string | null, confirmed: true, route: true, advertised: ["apa"], reads: 0, unavailable: false }));
vi.mock("../../../../../../src/client/api.ts", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (route: string) => {
    if (route === "settings.catalogue.get") {
      server.reads++;
      if (server.unavailable) return { ok: false, status: 503 };
      return { ok: true, status: 200, body: { keys: [{ key: "citation.style", kind: "enum", levels: ["institution"], values: [...server.advertised] }] } };
    }
    if (route === "work.citation-style.get" && !server.route) return { ok: false, status: 404 };
    return {
      ok: true, status: 200,
      body: route === "work.citation-style.get" ? { id: server.id, family: server.work, confirmed: server.confirmed }
        : { enabledCheckIds: [], lektaProfileId: null, citationStyle: "fusnote" },
    };
  },
}));

const WORK = "ogledni-rad-1";
const answers = (family: string | null, confirmed: boolean, id: string | null = null) =>
  vi.fn(stubCall<WorkStyleCall>(async () => ({ ok: true, status: 200, body: { id, family, confirmed } })));
const refuses = (status: number) => vi.fn(stubCall<WorkStyleCall>(async () => ({ ok: false, status })));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { document.body.innerHTML = ""; server.advertised = ["apa"]; server.reads = 0; server.unavailable = false; });

describe("readWorkStyle", () => {
  it("shows two faculties with a different style differently, with nothing to choose", async () => {
    const first = effectiveStyle((await readWorkStyle(answers("apa", true, "hr:ogledni-jedan"), WORK))!);
    const second = effectiveStyle((await readWorkStyle(answers("ieee", true, "hr:ogledni-dva"), WORK))!);
    expect([first.id, second.id]).toEqual(["apa", "ieee"]);
    expect([first.unconfirmed, first.note, second.unconfirmed, second.note]).toEqual([undefined, null, undefined, null]);
  });

  it("applies an unconfirmed family and says so", async () => {
    const read = (await readWorkStyle(answers("apa", false), WORK))!;
    expect(effectiveStyle(read)).toMatchObject({ id: "apa", note: "Stil fakulteta nije potvrđen.", unconfirmed: true });
  });

  it("does not take FPZG silently when no style is known", async () => {
    const read = (await readWorkStyle(answers(null, false), WORK))!;
    expect(read).toEqual({ kind: "unknown" });
    expect(effectiveStyle(read)).toMatchObject({ label: null, note: "Stil fakulteta nije poznat. Prikaz je privremen dok ne odabereš stil.", unconfirmed: true });
  });

  it("leaves a server without the route to the assignment's field, and keeps a failed read a failure", async () => {
    expect(await readWorkStyle(refuses(404), WORK)).toBeNull();
    expect(await readWorkStyle(refuses(503), WORK)).toEqual({ kind: "error" });
    expect(await readWorkStyle(refuses(0), WORK)).toEqual({ kind: "error" });
  });
});

describe("liveInstitutionStyle", () => {
  it("takes the style of a known work over the assignment's field, footnotes included", async () => {
    expect((await liveInstitutionStyle("ogledni-zadatak-2")).kind).toBe("footnote");
    noteWorkDocument("ogledni-zadatak-2", WORK);
    expect(effectiveStyle(await liveInstitutionStyle("ogledni-zadatak-2")).footnote).toBe(false);
    server.work = "fusnote";
    expect(effectiveStyle(await liveInstitutionStyle("ogledni-zadatak-2")).footnote).toBe(true);
  });
});

describe("chooseWorkStyle", () => {
  const put = (status: number) => vi.fn(stubCall<ChooseStyleCall>(async () =>
    status === 200 ? { ok: true, status, body: { id: null, family: "chicago", confirmed: false } } : { ok: false, status }));

  it("sends the choice for the work", async () => {
    const call = put(200);
    expect(await chooseWorkStyle(call, WORK, "chicago")).toBe("stored");
    expect(call).toHaveBeenCalledWith("work.citation-style.put", { params: { documentId: WORK }, query: undefined, body: { style: "chicago" } });
  });

  it.each(["harvard", "iso690"])("only sends %s when advertised", async (style) => {
    const call = put(200);
    expect(await chooseWorkStyle(call, WORK, style)).toBe("failed");
    expect(await chooseWorkStyle(call, WORK, "mla", ["mla"])).toBe("failed");
    expect(call).not.toHaveBeenCalled();
    expect(await chooseWorkStyle(call, WORK, style, [style])).toBe("stored");
    expect(call).toHaveBeenCalledExactlyOnceWith("work.citation-style.put", { params: { documentId: WORK }, query: undefined, body: { style } });
  });

  it("tells a closed choice from a failed one, and sends no unknown style", async () => {
    expect(await chooseWorkStyle(put(409), WORK, "apa")).toBe("closed");
    expect(await chooseWorkStyle(put(503), WORK, "apa")).toBe("failed");
    const call = put(200);
    expect(await chooseWorkStyle(call, WORK, "novi-stil")).toBe("failed");
    expect(call).not.toHaveBeenCalled();
  });
});

describe("StyleChoice", () => {
  it("chooses for that assignment and says when the choice was not stored", async () => {
    const choose = vi.fn(async () => "failed" as const);
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(<StyleChoice assignmentId="ogledni-zadatak" value="" choose={choose} />));
    const select = document.querySelector("select")!;
    expect(document.querySelector("label")!.textContent).toBe("Stil citiranja");
    await act(async () => { select.value = "chicago"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(choose).toHaveBeenCalledWith("ogledni-zadatak", "chicago");
    expect(document.querySelector('[role="alert"]')!.textContent).toBe("Izbor nije spremljen na poslužitelju. Pokušaj ponovno.");
    await act(async () => root.unmount());
  });
});

describe("the style menu (ED-POB-107)", () => {
  const draw = async (element: React.ReactElement) => {
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(element));
    return { root, select: document.querySelector("select")! };
  };

  it("offers the confirmed style of the faculty, already selected, under the faculty's name", async () => {
    const read = await readWorkStyle(answers("apa", true, "hr:efri"), WORK);
    expect(read).toMatchObject({ kind: "style", id: "apa", faculty: "hr:efri" });
    const { root, select } = await draw(<StyleChoice assignmentId="ogledni-zadatak" value="apa" confirmed faculty="hr:efri" />);
    await act(async () => { await import("./faculty-styles"); await new Promise((done) => setTimeout(done, 0)); });
    expect(select.selectedOptions[0]!.textContent).toBe("Harvard (službeni pravilnici EFRI)");
    expect(server.reads).toBe(0);
    expect([select.options.length, select.disabled, select.value]).toEqual([1, true, "apa"]);
    expect(document.querySelector("small")!.textContent).toBe("Ovaj je stil propisan i ne može se mijenjati. Navodi i popis oblikuju se stilom APA.");
    await act(async () => root.unmount());
  });

  it.each([["harvard", "Harvard"], ["iso690", "ISO 690"]])("offers %s once for a supporting server", async (value, label) => {
    server.advertised = ["apa", value, "mla"];
    const choose = vi.fn(async () => "stored" as const);
    const { root, select } = await draw(<StyleChoice assignmentId="ogled" value="apa" choose={choose} />);
    const added = [...select.options].filter((o) => ["harvard", "iso690", "mla"].includes(o.value));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ value, textContent: label, disabled: false });
    expect(choose).not.toHaveBeenCalled();
    await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(choose).toHaveBeenCalledExactlyOnceWith("ogled", value);
    await act(async () => root.render(<StyleChoice assignmentId="ogled" value={value} choose={choose} />));
    expect(select.value).toBe(value);
    expect(select.selectedOptions[0]?.disabled).toBe(false);
    expect(document.querySelector("small")!.textContent).not.toContain("ponovno odabrati");
    expect(server.reads).toBe(1);
    await act(async () => root.unmount());
  });

  it.each([["harvard", "Harvard"], ["iso690", "ISO 690"]])("shows the stored %s without offering it again", async (value, label) => {
    const choose = vi.fn(async () => "stored" as const);
    const { root, select } = await draw(<StyleChoice assignmentId="ogled" value={value} choose={choose} />);
    expect(select.value).toBe(value);
    expect(select.selectedOptions[0]).toMatchObject({ disabled: true, textContent: label });
    expect(select.options.length).toBe(7);
    expect(document.getElementById(select.getAttribute("aria-describedby")!)?.textContent).toContain("ponovno odabrati");
    expect(choose).not.toHaveBeenCalled();
    await act(async () => { select.value = "apa"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(choose).toHaveBeenCalledExactlyOnceWith("ogled", "apa");
    await act(async () => root.unmount());
  });

  it("keeps the saved value but does not reuse permission from a different assignment after a 503", async () => {
    server.advertised = ["apa", "harvard", "iso690"];
    const choose = vi.fn(async () => "stored" as const);
    const { root, select } = await draw(<StyleChoice assignmentId="prvi" value="" choose={choose} />);
    expect([select.value, select.options.length]).toEqual(["", 9]);
    server.unavailable = true;
    await act(async () => root.render(<StyleChoice assignmentId="drugi" value="harvard" choose={choose} />));
    expect(select.value).toBe("harvard");
    expect(select.selectedOptions[0]?.disabled).toBe(true);
    expect(select.querySelector('option[value="iso690"]')).toBeNull();
    await act(async () => { select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(choose).not.toHaveBeenCalled();
    expect(server.reads).toBe(2);
    await act(async () => root.unmount());
  });

  it("selects nothing by itself where no style is confirmed", async () => {
    const { root, select } = await draw(<StyleChoice assignmentId="ogledni-zadatak" value="" />);
    expect([select.value, select.disabled, select.options.length]).toEqual(["", false, 7]);
    await act(async () => root.unmount());
  });

  it("links the note to the menu", async () => {
    const { root, select } = await draw(<StyleChoice assignmentId="ogledni-zadatak" value="" />);
    expect(document.getElementById(select.getAttribute("aria-describedby")!)!.tagName).toBe("SMALL");
    await act(async () => root.unmount());
  });

  it("draws the row's menu empty for a faculty style nobody confirmed, and none from the assignment's field", async () => {
    Object.assign(server, { work: "apa", id: "hr:efri", confirmed: false, route: true });
    noteWorkDocument("ogledni-zadatak-3", WORK);
    const own = await draw(<StyleRow assignmentId="ogledni-zadatak-3" />);
    expect([own.select.value, own.select.disabled]).toEqual(["", false]);
    await act(async () => own.root.unmount());
    document.body.innerHTML = "";

    server.route = false;
    const older = await draw(<StyleRow assignmentId="ogledni-zadatak-3" />);
    expect(older.select).toBeNull();
    expect(document.body.textContent).not.toBe("");
    await act(async () => older.root.unmount());
  });

  it("tells a faculty's unconfirmed style from the student's own choice", async () => {
    expect(await readWorkStyle(answers("apa", false, "hr:efri"), WORK)).toMatchObject({ unconfirmed: true, faculty: "hr:efri" });
    expect(await readWorkStyle(answers("apa", false), WORK)).not.toHaveProperty("faculty");
  });
});
