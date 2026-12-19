// @vitest-environment jsdom
// WEB-MENTOR-OPTEREC in the browser: react-dom/client over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import MentorWorkloadRoute from "./routes";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const mentor = (id: string, over: Record<string, unknown> = {}) => ({
  mentorId: `${id.repeat(8)}-1111-4111-8111-111111111111`, name: { givenName: "Ana", familyName: `Mentor${id}` }, mentees: 3, awaitingReview: 2, ...over,
});
const answer = (mentors: unknown[]) => ({ asOf: "2026-12-12T10:00:00.000Z", mentors });

function stub(handler: () => Response) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    urls.push(new URL(request.url, "http://localhost").pathname);
    return handler();
  });
  return urls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === "/ustanova/opterecenje-mentora") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(MentorWorkloadRoute))); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";

describe("Opterećenje mentora", () => {
  it("prikazuje broj studenata i radova na pregledu po mentoru, bez ocjene", async () => {
    const urls = stub(() => Response.json(answer([mentor("a"), mentor("b", { name: null, mentees: 0, awaitingReview: 0 })])));
    await mount();
    expect(urls.some((u) => u.endsWith("/institution/mentor-workload"))).toBe(true);
    expect(host!.querySelector("h1")?.textContent).toBe("Opterećenje mentora");
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(2);
    const summaries = host!.querySelectorAll("td[data-summary]");
    expect(Array.from(summaries, cell => cell.textContent)).toEqual(["Za pregled 2", "Za pregled 0"]);
    expect(summaries[0]?.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe("Za pregled");
    expect(summaries[0]?.getAttribute("data-label")).toBe("Radovi koji čekaju pregled");
    expect(text()).toContain("Ana Mentora");
    expect(text()).toContain("Bez prikazanog imena");
    expect(text()).toContain("Stanje na dan:");
    expect(text()).not.toMatch(/ocjen/i);
  });

  it("prazan popis kaže da nema mentora, a ne da je došlo do greške", async () => {
    stub(() => Response.json(answer([])));
    await mount();
    expect(text()).toContain("Ustanova još nema mentora");
    expect(text()).not.toContain("trenutačno nije dostupno");
  });

  it("neispravan oblik odgovora je 'nedostupno', ne prazan popis, i može se ponoviti", async () => {
    let calls = 0;
    stub(() => { calls += 1; return calls === 1 ? Response.json({ mentors: "x" }) : Response.json(answer([mentor("a")])); });
    await mount();
    expect(text()).toContain("trenutačno nije dostupno");
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(0);
    const retry = [...host!.querySelectorAll("button")].find((b) => b.textContent === "Pokušaj ponovno") as HTMLButtonElement;
    await act(async () => { retry.click(); });
    await settle();
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("403 prikazuje stanje bez pristupa, ne tablicu", async () => {
    stub(() => Response.json({ error: "forbidden" }, { status: 403 }));
    await mount();
    expect(host!.querySelectorAll("table")).toHaveLength(0);
    expect(text()).toContain("pristup");
  });

  it("poslužiteljska greška 503 je 'nedostupno'", async () => {
    stub(() => Response.json({ error: "unavailable" }, { status: 503 }));
    await mount();
    expect(text()).toContain("trenutačno nije dostupno");
  });

  it("kaže da prijenos mentorstva i zamjena još nisu dostupni, bez gumba", async () => {
    stub(() => Response.json(answer([mentor("a")])));
    await mount();
    expect(text()).toContain("Prijenos mentorstva i zamjena");
    expect(text()).toContain("još nisu dostupni");
    const note = [...host!.querySelectorAll("h2")].find((h) => h.textContent?.includes("Prijenos mentorstva"));
    expect(note).toBeDefined();
    expect(note!.parentElement!.querySelectorAll("button")).toHaveLength(0);
    expect([...host!.querySelectorAll("button")].some(b => /prenes|zamijen|prijenos|zamjena/i.test(b.textContent ?? ""))).toBe(false);
  });
});
