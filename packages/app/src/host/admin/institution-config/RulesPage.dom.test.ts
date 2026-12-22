// @vitest-environment jsdom
// ARH-W2: publishing a faculty rule. The outcome and the entry outlive a 409, a refusal and a failed reread.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import RulesPage from "./RulesPage";

vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const version = (versionNo: number, evidenceProfile = "basic") => ({
  versionNo, aiPolicy: "prohibited", aiPurposes: [], evidenceProfile, importAllowed: false, origin: "operator", publishedAt: "2026-10-01T10:00:00.000Z",
});
const rules = (...versions: unknown[]) => Response.json({ rules: [{ workType: "seminar_paper", versions }] });
const refusal = (status: number, code: string) => Response.json({ error: code, code, messageKey: `errors.${code}`, status }, { status });

function stub(get: (nth: number) => Response | Promise<Response>, post: () => Response | Promise<Response>) {
  const based: number[] = [];
  let gets = 0;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    if (request.method === "GET") return get(++gets);
    based.push((JSON.parse(await request.text()) as { basedOnVersionNo: number }).basedOnVersionNo);
    return post();
  });
  return based;
}
async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(RulesPage)); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label);
const click = async (label: string) => { await act(async () => { button(label)!.click(); }); await settle(); };
const importBox = () => {
  const label = [...host!.querySelectorAll("label")].find((l) => l.textContent?.includes("uvoz") === true || l.textContent?.includes("Uvoz") === true)!;
  return (label.querySelector("input") ?? document.getElementById(label.htmlFor)) as HTMLInputElement;
};
const publish = async () => { await click("Pregledaj razliku"); await click("Objavi novu verziju"); };
const enter = async () => { await act(async () => { importBox().click(); }); };
const profile = () => [...host!.querySelectorAll("select")].find((s) => s.querySelector('option[value="extended"]') !== null)!;
const chooseProfile = async (value: string) => {
  await act(async () => { profile().value = value; profile().dispatchEvent(new Event("change", { bubbles: true })); });
};

/** The controls the person could still change: a field inside a disabled fieldset is locked too. */
const open = () => [...host!.querySelectorAll<HTMLElement>("input, select, textarea")].filter((el) => !el.matches(":disabled, fieldset:disabled *"));

describe("Pravila fakulteta: ishod objave", () => {
  it("409 čuva unos, traži novi pregled razlike i objavljuje na temelju nove verzije", async () => {
    const based = stub((n) => (n === 1 ? rules(version(1)) : rules(version(1), version(2, "extended"))), () => refusal(409, "conflict"));
    await mount();
    await enter();
    await publish();
    expect(importBox().checked).toBe(true);
    expect(document.activeElement?.textContent).toContain("objavljena novija verzija");
    expect(button("Objavi novu verziju")).toBeUndefined();
    await publish();
    expect(based).toEqual([1, 2]);
  });

  it("objava ostaje rečena i kad ponovno čitanje padne", async () => {
    stub((n) => (n === 2 ? new Response("{}", { status: 503 }) : n === 1 ? rules(version(1)) : rules(version(1), { ...version(2), importAllowed: true })), () => Response.json({ versionNo: 2, publishedAt: "2026-11-21T09:00:00.000Z" }, { status: 201 }));
    await mount();
    await enter();
    await publish();
    expect(document.activeElement?.textContent).toBe("Objavljena je verzija 2.");
    expect(text()).toContain("Prikaz se nije osvježio");
    await click("Osvježi prikaz");
    expect(document.activeElement?.textContent).toContain("Prikaz je osvježen");
    expect(text()).not.toContain("Prikaz se nije osvježio");
    expect(text()).toContain("Verzija 2");
    // The form holds what was just published, so the same rules cannot be published a second time.
    expect(importBox().checked).toBe(true);
    await click("Pregledaj razliku");
    expect(text()).toContain("Nema promjena u odnosu na verziju na snazi");
    expect(button("Objavi novu verziju")).toBeUndefined();
  });

  it.each([
    ["503", () => refusal(503, "unavailable")],
    ["nečitljiv odgovor", () => Response.json({ surprise: true }, { status: 201 })],
  ])("%s ne tvrdi da ništa nije promijenjeno i čuva unos", async (_, answer) => {
    stub(() => rules(version(1)), answer);
    await mount();
    await enter();
    await publish();
    expect(text()).not.toContain("Ništa nije promijenjeno");
    expect(document.activeElement?.textContent).toContain("Nije potvrđeno je li verzija objavljena");
    expect(importBox().checked).toBe(true);
  });

  it("403 pri objavi čuva unos", async () => {
    stub(() => rules(version(1)), () => refusal(403, "forbidden"));
    await mount();
    await enter();
    await publish();
    expect(document.activeElement?.textContent).toContain("Nemate pravo na ovu radnju");
    expect(importBox().checked).toBe(true);
  });

  it("nakon objave obrazac kreće od objavljene verzije", async () => {
    stub((n) => (n === 1 ? rules(version(1)) : rules(version(1), { ...version(2), importAllowed: true })), () => Response.json({ versionNo: 2, publishedAt: "2026-11-21T09:00:00.000Z" }, { status: 201 }));
    await mount();
    await enter();
    await publish();
    expect(importBox().checked).toBe(true);
    await click("Pregledaj razliku");
    expect(button("Objavi novu verziju")).toBeUndefined();
  });

  it("objavljeno, osvježavanje padne, novi unos, 409, osvježavanje uspije: novi unos ostaje", async () => {
    let posts = 0;
    stub(
      (n) => (n === 2 ? new Response("{}", { status: 503 }) : n === 1 ? rules(version(1)) : rules(version(1), { ...version(2), importAllowed: true })),
      () => (++posts === 1 ? Response.json({ versionNo: 2, publishedAt: "2026-11-21T09:00:00.000Z" }, { status: 201 }) : refusal(409, "conflict")),
    );
    await mount();
    await enter();
    await publish();
    await chooseProfile("extended");
    await publish();
    expect(document.activeElement?.textContent).toContain("objavljena novija verzija");
    expect(profile().value).toBe("extended");
  });

  it("422 bez imena polja kaže se na obrascu i čuva unos", async () => {
    stub(() => rules(version(1)), () => refusal(422, "invalid_input"));
    await mount();
    await enter();
    await publish();
    expect(document.activeElement?.textContent).toContain("nije prihvatio ove vrijednosti");
    expect(importBox().checked).toBe(true);
    expect(button("Objavi novu verziju")).toBeUndefined();
  });

  it("dok objava traje pravila i vrsta rada se ne mogu mijenjati, a nakon odbijanja unos ostaje i opet je otvoren", async () => {
    let answer!: (response: Response) => void;
    const held = new Promise<Response>((done) => { answer = done; });
    stub(() => rules(version(1)), () => held);
    await mount();
    await enter();
    const before = open().length;
    await publish();
    expect(open()).toEqual([]);
    await act(async () => { answer(refusal(403, "forbidden")); });
    await settle();
    expect(open()).toHaveLength(before);
    expect(importBox().checked).toBe(true);
  });

  it("nakon objave obrazac ostaje zaključan dok se popis ponovno ne pročita", async () => {
    let answer!: (response: Response) => void;
    const reread = new Promise<Response>((done) => { answer = done; });
    stub((n) => (n === 1 ? rules(version(1)) : reread), () => Response.json({ versionNo: 2, publishedAt: "2026-11-21T09:00:00.000Z" }, { status: 201 }));
    await mount();
    await enter();
    await publish();
    expect(importBox().matches(":disabled")).toBe(true);
    expect(profile().matches(":disabled, fieldset:disabled *")).toBe(true);
    await act(async () => { answer(rules(version(1), { ...version(2), importAllowed: true })); });
    await settle();
    expect(importBox().matches(":disabled")).toBe(false);
  });
});
