// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

import { CalendarFeedSettings } from "./CalendarFeedSettings";
import type { CalendarFeedPort, FeedRead, FeedState } from "./port";

vi.mock("../region/use-region", () => ({ useRegion: () => ({ region: { timeZone: "Europe/Zagreb" } }) }));
const language = vi.hoisted(() => ({ locale: "hr" as "hr" | "en" }));
vi.mock("../../../i18n", () => ({ useLocale: () => language }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const AT = "2026-12-01T10:00:00.000Z";
const URL_1 = "https://ustanova.test/api/v1/public/calendar/prva";
const none: FeedState = { active: false, createdAt: null };
const live: FeedState = { active: true, createdAt: AT };
let root: Root;

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

async function mount(port: CalendarFeedPort) {
  const host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(h(CalendarFeedSettings, { port })));
  return host;
}

const button = (scope: Element, name: string) => Array.from(scope.querySelectorAll("button")).find((b) => b.textContent === name);
const press = async (scope: Element, name: string) => {
  const target = button(scope, name);
  expect(target, name).toBeDefined();
  await act(async () => target!.click());
};
const address = (host: Element) => host.querySelector<HTMLInputElement>("input[readonly]")?.value;

function fake(reads: FeedRead[], over: Partial<CalendarFeedPort> = {}): CalendarFeedPort {
  return {
    read: vi.fn(async () => (reads.length > 1 ? reads.shift()! : reads[0]!)),
    create: vi.fn(async () => ({ kind: "created" as const, createdAt: AT, url: URL_1 })),
    revoke: vi.fn(async () => ({ kind: "revoked" as const, state: none })),
    courses: vi.fn(async () => ({ kind: "ready" as const, courses: [{ id: "k1", name: "Metode" }, { id: "k2", name: "Sustavi" }] })),
    createForCourses: vi.fn(async () => ({ kind: "created" as const, createdAt: AT, url: URL_1 })),
    ...over,
  };
}

it("makes a link, shows its address once and puts it on the clipboard", async () => {
  const writeText = vi.fn(async () => undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const host = await mount(fake([{ kind: "ready", state: none }]));
  expect(address(host)).toBeUndefined();
  await press(host, "Stvori vezu");
  expect(address(host)).toBe(URL_1);
  await press(host, "Stavi adresu u međuspremnik");
  expect(writeText).toHaveBeenCalledWith(URL_1);
  expect(host.textContent).toContain("Adresa je u međuspremniku.");
});

it("says so when the clipboard is refused and keeps the address", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  const host = await mount(fake([{ kind: "ready", state: none }]));
  await press(host, "Stvori vezu");
  await press(host, "Stavi adresu u međuspremnik");
  expect(host.textContent).toContain("Adresa nije stavljena u međuspremnik.");
  expect(address(host)).toBe(URL_1);
});

it("does not know the address of an existing link, and replaces or revokes it only after a confirmation", async () => {
  const port = fake([{ kind: "ready", state: live }]);
  const host = await mount(port);
  expect(address(host)).toBeUndefined();
  expect(host.textContent).toContain("samo odmah nakon stvaranja");
  await press(host, "Stvori novu vezu");
  await press(host.querySelector("dialog")!, "Odustani");
  await press(host, "Opozovi vezu");
  expect(port.create).not.toHaveBeenCalled();
  expect(port.revoke).not.toHaveBeenCalled();
  await press(host.querySelector("dialog")!, "Opozovi vezu");
  expect(port.revoke).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain("Nemate važeću vezu za kalendar.");
});

it("never says revoked when the server did not confirm it", async () => {
  const host = await mount(fake([{ kind: "ready", state: live }], { revoke: async () => ({ kind: "failed" }) }));
  await press(host, "Opozovi vezu");
  await press(host.querySelector("dialog")!, "Opozovi vezu");
  expect(host.textContent).toContain("Nije potvrđeno da je veza opozvana.");
  expect(host.textContent).not.toContain("Veza je opozvana.");
  expect(button(host, "Opozovi vezu")).toBeDefined();
});

it("drops an address the server no longer names after an unconfirmed replacement", async () => {
  const create = vi.fn<CalendarFeedPort["create"]>()
    .mockResolvedValueOnce({ kind: "created", createdAt: AT, url: URL_1 })
    .mockResolvedValueOnce({ kind: "failed" });
  const later: FeedState = { active: true, createdAt: "2026-12-02T10:00:00.000Z" };
  const host = await mount(fake([{ kind: "ready", state: none }, { kind: "ready", state: later }], { create }));
  await press(host, "Stvori vezu");
  await press(host, "Stvori novu vezu");
  await press(host.querySelector("dialog")!, "Stvori novu vezu");
  expect(host.textContent).toContain("Nije potvrđeno da je veza stvorena.");
  expect(address(host)).toBeUndefined();
});

it("holds the other action while one is running", async () => {
  const host = await mount(fake([{ kind: "ready", state: live }], { revoke: () => new Promise(() => undefined) }));
  await press(host, "Opozovi vezu");
  await press(host.querySelector("dialog")!, "Opozovi vezu");
  expect(button(host, "Stvori novu vezu")!.disabled).toBe(true);
});

it("offers a retry only when the state could not be read", async () => {
  const host = await mount(fake([{ kind: "unavailable" }, { kind: "ready", state: none }]));
  expect(host.textContent).not.toContain("Nemate važeću vezu");
  await press(host, "Pokušaj ponovno");
  expect(host.textContent).toContain("Nemate važeću vezu");
});

it.each(["signedOut", "denied"] as const)("shows %s without a way to make a link", async (kind) => {
  const host = await mount(fake([{ kind }]));
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
  expect(host.querySelectorAll("button")).toHaveLength(0);
});

const boxes = (host: Element) => Array.from(host.querySelectorAll<HTMLInputElement>("input[type=checkbox]"));
const names = (host: Element) => boxes(host).map((box) => box.parentElement!.textContent);

it("starts with all courses and writes the date in words", async () => {
  const port = fake([{ kind: "ready", state: live }]);
  const host = await mount(port);
  expect(host.textContent).toContain("1. prosinca 2026.");
  expect(names(host)).toEqual(["Svi kolegiji", "Metode", "Sustavi"]);
  expect(boxes(host).map((box) => box.checked)).toEqual([true, false, false]);
  expect(host.textContent).toContain("Stara adresa odmah prestaje vrijediti.");
  expect(host.textContent).not.toContain("mentorskih radova");
  await press(host, "Stvori novu vezu");
  await press(host.querySelector("dialog")!, "Stvori novu vezu");
  expect(port.create).toHaveBeenCalled();
  expect(port.createForCourses).not.toHaveBeenCalled();
});

it("makes a link for the picked courses only after saying the old one stops working", async () => {
  const port = fake([{ kind: "ready", state: live }]);
  const host = await mount(port);
  await act(async () => boxes(host)[1]!.click());
  expect(boxes(host)[0]!.checked).toBe(false);
  expect(host.textContent).toContain("mentorskih radova");
  await press(host, "Stvori novu vezu");
  expect(port.createForCourses).not.toHaveBeenCalled();
  const dialog = host.querySelector("dialog")!;
  expect(dialog.textContent).toContain("samo ove kolegije: Metode.");
  await press(dialog, "Stvori novu vezu");
  expect(port.createForCourses).toHaveBeenCalledWith(["k1"]);
  expect(port.create).not.toHaveBeenCalled();
  expect(address(host)).toBe(URL_1);
});

it("keeps the old link when a course is no longer the student's and reads the list again", async () => {
  const port = fake([{ kind: "ready", state: none }], { createForCourses: vi.fn(async () => ({ kind: "notYours" as const })) });
  const host = await mount(port);
  await act(async () => boxes(host)[2]!.click());
  await press(host, "Stvori vezu");
  expect(host.textContent).toContain("Veza nije promijenjena.");
  expect(port.courses).toHaveBeenCalledTimes(2);
  expect(address(host)).toBeUndefined();
});

it("covers loading, a failed read with a retry and no courses", async () => {
  let answer: (value: { kind: "unavailable" }) => void = () => {};
  const courses = vi.fn()
    .mockImplementationOnce(() => new Promise((done) => { answer = done; }))
    .mockResolvedValueOnce({ kind: "ready", courses: [] });
  const host = await mount(fake([{ kind: "ready", state: none }], { courses }));
  expect(host.textContent).toContain("Učitavam kolegije…");
  await act(async () => answer({ kind: "unavailable" }));
  expect(host.textContent).toContain("Kolegije trenutačno nije moguće pročitati.");
  await press(host, "Pokušaj ponovno");
  expect(host.textContent).toContain("Trenutačno niste ni na jednom kolegiju.");
});

it("IDN-16: shows the whole section in English, with no Croatian word, and keeps a standing line in the current language", async () => {
  language.locale = "en";
  try {
    const host = await mount(fake([{ kind: "ready", state: none }]));
    await act(async () => { await import("./messages.en"); });
    expect(host.textContent).toContain("Calendar link");
    await press(host, "Create link");
    expect(host.textContent).toContain("The link is created.");
    expect(host.textContent).toContain("All courses");
    expect(host.textContent).toContain("1 December 2026");
    // Course names are data; every other letter with a Croatian mark would be an untranslated word.
    expect(host.textContent!.replace(/Metode|Sustavi/g, "")).not.toMatch(/[čćžšđ]|Veza|Kolegij|kalendar/i);
  } finally {
    language.locale = "hr";
  }
});
