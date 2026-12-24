// @vitest-environment jsdom
// NF-N-OBJAVA-WEB: "Nova objava" on the course and group page: target, title, text, preview, then the server's word.
// The list changes only after the server confirmed (B-6); a signed-out answer keeps the text. Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { announcementOf, type AnnouncementsRead } from "../../../student/courses/announcements";
import type { AnnouncementsReader } from "../../../student/courses/AnnouncementList";
import CourseAnnouncements from "./CourseAnnouncements";
import type { AnnouncementsPort, Group, PostOutcome } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e10";
const G1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e11";
const G2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e12";
const GROUPS: Group[] = [{ id: G2, name: "Grupa B" }, { id: G1, name: "Grupa A" }];
const row = (n: number, extra: object = {}) => announcementOf({
  announcementId: `8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0f0${n}`, groupId: null, title: `Raniji naslov ${n}`, body: "Raniji tekst.", authorId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e20",
  correctsId: null, createdAt: "2026-12-01T09:00:00.000Z", ...extra,
})!;

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

function setup(over: { post?: AnnouncementsPort["post"]; groups?: Group[] | null; groupName?: string; pages?: AnnouncementsRead[]; signIn?: () => void } = {}) {
  const pages = [...(over.pages ?? [])];
  const read = vi.fn(async () => pages.length > 1 ? pages.shift()! : pages[0] ?? ({ kind: "ready", page: { announcements: [], nextBefore: null } } as AnnouncementsRead)) as unknown as AnnouncementsReader;
  const post = vi.fn(over.post ?? (async (): Promise<PostOutcome> => ({ kind: "unknown" })));
  const port: AnnouncementsPort = { post, groups: async () => (over.groups === undefined ? GROUPS : over.groups) };
  return { read, post, port, props: { courseId: COURSE, port, read, ...(over.groupName === undefined ? {} : { groupName: over.groupName }), ...(over.signIn === undefined ? {} : { signIn: over.signIn }) } };
}

async function mount(props: Parameters<typeof CourseAnnouncements>[0]) {
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(CourseAnnouncements, props)); });
  return host;
}
const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;
async function type(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); });
}
const field = (host: HTMLElement, label: string) => document.getElementById([...host.querySelectorAll("label")].find((l) => l.textContent === label)!.getAttribute("for")!) as HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement;
const violations = async (host: HTMLElement) => (await axe.run(host, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

async function fill(host: HTMLElement, title = "Promjena termina", body = "Predavanje je u srijedu.") {
  await act(async () => button(host, "Nova objava").click());
  await type(field(host, "Naslov"), title);
  await type(field(host, "Tekst objave"), body);
}

describe("Nova objava", () => {
  it("limits the filtered roster shortcut to the resolved group", async () => {
    history.replaceState(null, "", "#objava-grupi");
    const s = setup({ groupName: "Grupa B" });
    const host = await mount(s.props);
    expect(host.querySelector('[data-testid="objava-cilj"]')?.textContent).toBe("Grupa B");
    expect(host.querySelector("select")).toBeNull();
    expect(window.location.hash).toBe("");
    expect(s.post).not.toHaveBeenCalled();
  });

  it("does not fall back to a course post when the selected group disappears", async () => {
    history.replaceState(null, "", "#objava-grupi");
    const s = setup({ groupName: "Grupa B", groups: [] });
    const host = await mount(s.props);
    expect(host.querySelector("form")).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('[role="status"]'));
    expect(document.activeElement?.textContent).toContain("Objava se ne može poslati.");
    expect(window.location.hash).toBe("");
    expect(s.post).not.toHaveBeenCalled();
  });

  it("keeps a closed draft separate for each roster group and clears only a confirmed post", async () => {
    const s = setup({ post: async () => ({ kind: "posted", announcement: row(1, { groupId: G1 }) }) });
    const host = await mount({ ...s.props, groupName: "Grupa A" });
    const group = async (groupName: string) => {
      await act(async () => { root?.render(h(CourseAnnouncements, { ...s.props, groupName })); });
      await act(async () => button(host, "Nova objava").click());
    };
    await fill(host, "Samo za A", "Poruka za A");
    await act(async () => button(host, "Odustani").click());
    await group("Grupa B");
    expect(field(host, "Naslov").value).toBe("");
    await type(field(host, "Naslov"), "Samo za B");
    await act(async () => button(host, "Odustani").click());
    await group("Grupa A");
    expect(field(host, "Naslov").value).toBe("Samo za A");
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Objavi").click());
    expect(s.post).toHaveBeenCalledWith(COURSE, { title: "Samo za A", body: "Poruka za A", groupId: G1 }, new Set());
    await group("Grupa B");
    expect(field(host, "Naslov").value).toBe("Samo za B");
    await act(async () => button(host, "Odustani").click());
    await group("Grupa A");
    expect(field(host, "Naslov").value).toBe("");
  });

  it("requires a fresh recipient choice when a previously selected group no longer exists", async () => {
    const s = setup();
    const host = await mount(s.props);
    await fill(host);
    await type(field(host, "Kome se šalje"), G1);
    await act(async () => button(host, "Odustani").click());
    await act(async () => { root?.render(h(CourseAnnouncements, { ...s.props, groupName: "Grupa B" })); });
    const gone = setup({ groups: [] });
    await act(async () => { root?.render(h(CourseAnnouncements, gone.props)); });
    await act(async () => button(host, "Nova objava").click());
    expect(field(host, "Naslov").value).toBe("Promjena termina");
    expect(field(host, "Kome se šalje").value).toBe(G1);
    await act(async () => button(host, "Pregled").click());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Odaberite grupu");
    expect(gone.post).not.toHaveBeenCalled();
    await type(field(host, "Kome se šalje"), "");
    await act(async () => button(host, "Pregled").click());
    expect(host.textContent).toContain("Šalje se: Cijeli kolegij");
  });

  it("opens and focuses the course composer from the dashboard without sending", async () => {
    history.replaceState(null, "", "#nova-objava");
    const { props, post } = setup();
    const host = await mount(props);
    expect(document.activeElement).toBe(field(host, "Naslov"));
    expect(window.location.hash).toBe("");
    expect(post).not.toHaveBeenCalled();
  });

  it("shows a single recipient choice in the dashboard and describes the final action with course and group", async () => {
    const s = setup();
    const closeComposer = vi.fn();
    const host = await mount({ ...s.props, courseName: "Seminar", closeComposer });
    expect(host.querySelector("dialog")).toBeNull();
    await type(field(host, "Kome se šalje"), G2);
    await type(field(host, "Naslov"), "Termin");
    await type(field(host, "Tekst objave"), "Novi termin");
    await act(async () => button(host, "Pregled").click());
    const recipient = button(host, "Objavi").getAttribute("aria-describedby")!;
    expect(document.getElementById(recipient)?.textContent).toBe("Seminar – Šalje se: Grupa B");
    expect(s.post).not.toHaveBeenCalled();
    await act(async () => button(host, "Natrag na uređivanje").click());
    expect(field(host, "Kome se šalje").value).toBe(G2);
    await act(async () => button(host, "Odustani").click());
    expect(closeComposer).toHaveBeenCalledTimes(1);
  });

  it("focuses validation and preview, restores the launcher on Escape and retains the unsent draft", async () => {
    const s = setup();
    const host = await mount(s.props);
    await fill(host, "Termin", "");
    const dialog = host.querySelector("dialog[open]")!;
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    await act(async () => button(host, "Pregled").click());
    const body = field(host, "Tekst objave");
    expect(document.activeElement).toBe(body);
    expect(body.getAttribute("aria-describedby")?.split(" ")).toContain(dialog.querySelector('[role="alert"]')!.id);
    await type(body, "U srijedu");
    expect(body.hasAttribute("aria-invalid")).toBe(false);
    await act(async () => button(host, "Pregled").click());
    expect(document.activeElement).toBe(dialog.querySelector("h3"));
    await act(async () => { dialog.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(host.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(button(host, "Nova objava"));
    await act(async () => button(host, "Nova objava").click());
    expect(field(host, "Tekst objave").value).toBe("U srijedu");
    expect(s.post).not.toHaveBeenCalled();
  });

  it("is closed at first, lists the earlier announcements, and has no axe findings open", async () => {
    const s = setup({ pages: [{ kind: "ready", page: { announcements: [row(1), row(2, { groupId: G1 })], nextBefore: null } }] });
    const host = await mount(s.props);
    expect(host.querySelector('[data-testid="objava-obrazac"]')).toBeNull();
    const titles = [...host.querySelectorAll('[data-testid="objava"] h3')].map((e) => e.textContent);
    expect(titles).toEqual(["Raniji naslov 1", "Raniji naslov 2"]);
    expect(host.textContent).toContain("Cijeli kolegij");
    expect(host.textContent).toContain("Grupa A");
    expect(await violations(host)).toEqual([]);
    await act(async () => button(host, "Nova objava").click());
    expect(await violations(host)).toEqual([]);
  });

  it("offers the whole course and the groups alphabetically; nothing is sent before the preview is confirmed", async () => {
    const s = setup();
    const host = await mount(s.props);
    await act(async () => button(host, "Nova objava").click());
    expect([...field(host, "Kome se šalje").options].map((o) => o.textContent)).toEqual(["Cijeli kolegij", "Grupa A", "Grupa B"]);
    await type(field(host, "Naslov"), "Promjena termina");
    await type(field(host, "Tekst objave"), "Predavanje je u srijedu.");
    await act(async () => button(host, "Pregled").click());
    expect(host.querySelector('[data-testid="objava-pregled-naslov"]')?.textContent).toBe("Promjena termina");
    expect(host.querySelector('[data-testid="objava-pregled-tekst"]')?.textContent).toBe("Predavanje je u srijedu.");
    expect(host.textContent).toContain("Šalje se: Cijeli kolegij");
    expect(s.post).not.toHaveBeenCalled();
    expect(await violations(host)).toEqual([]);
  });

  it("asks for a title and a text before any preview", async () => {
    const s = setup();
    const host = await mount(s.props);
    await act(async () => button(host, "Nova objava").click());
    await act(async () => button(host, "Pregled").click());
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Upišite naslov objave.");
    await type(field(host, "Naslov"), "Naslov");
    await act(async () => button(host, "Pregled").click());
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Upišite tekst objave.");
    expect(host.querySelector('[data-testid="objava-pregled"]')).toBeNull();
    expect(s.post).not.toHaveBeenCalled();
  });

  it("says posted only after the server's 201, then reads the list again and closes the form", async () => {
    const posted = row(3, { title: "Promjena termina" });
    const s = setup({
      post: async () => ({ kind: "posted", announcement: posted }),
      pages: [{ kind: "ready", page: { announcements: [], nextBefore: null } }, { kind: "ready", page: { announcements: [posted], nextBefore: null } }],
    });
    const host = await mount(s.props);
    await type((await (async () => { await act(async () => button(host, "Nova objava").click()); return field(host, "Kome se šalje"); })()), G1);
    await type(field(host, "Naslov"), "Promjena termina");
    await type(field(host, "Tekst objave"), "Predavanje je u srijedu.");
    await act(async () => button(host, "Pregled").click());
    expect(host.textContent).toContain("Šalje se: Grupa A");
    expect(host.textContent).not.toContain("Objava je poslana.");
    await act(async () => button(host, "Objavi").click());
    expect(s.post).toHaveBeenCalledWith(COURSE, { title: "Promjena termina", body: "Predavanje je u srijedu.", groupId: G1 }, new Set());
    expect(host.querySelector('[data-testid="objava-poruka"]')?.textContent).toContain("Objava je poslana.");
    expect(host.querySelector('[data-testid="objava-obrazac"]')).toBeNull();
    expect(host.querySelectorAll('[data-testid="objava"]')).toHaveLength(1);
    expect(s.read).toHaveBeenCalledTimes(2);
    expect(await violations(host)).toEqual([]);
  });

  it("sends the whole course without a groupId", async () => {
    const s = setup({ post: async () => ({ kind: "posted", announcement: row(4) }) });
    const host = await mount(s.props);
    await fill(host);
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Objavi").click());
    expect(s.post).toHaveBeenCalledWith(COURSE, { title: "Promjena termina", body: "Predavanje je u srijedu.", groupId: "" }, new Set());
  });

  it("an answer that does not prove the post is not called a success; the text stays and the list is read again", async () => {
    const s = setup({ post: async () => ({ kind: "unknown" }) });
    const host = await mount(s.props);
    await fill(host);
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Objavi").click());
    const message = host.querySelector('[data-testid="objava-poruka"]')!;
    expect(message.textContent).toContain("Nije potvrđeno je li objava poslana.");
    expect(message.textContent).not.toContain("Objava je poslana.");
    expect(message.getAttribute("role")).toBe("alert");
    expect(host.querySelector('[data-testid="objava-pregled-naslov"]')?.textContent).toBe("Promjena termina");
    expect(s.post).toHaveBeenCalledTimes(1);
    expect(s.read).toHaveBeenCalledTimes(2);
  });

  it("signed out: keeps the text, offers AAI sign-in and does not post again by itself", async () => {
    const signIn = vi.fn();
    const s = setup({ post: async () => ({ kind: "signedOut" }), signIn });
    const host = await mount(s.props);
    await fill(host);
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Objavi").click());
    expect(host.textContent).toContain("Prijava je istekla.");
    expect(host.querySelector('[data-testid="objava-pregled-tekst"]')?.textContent).toBe("Predavanje je u srijedu.");
    await act(async () => button(host, "Prijavi se").click());
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(s.post).toHaveBeenCalledTimes(1);
  });

  it.each([["signedOut", "Prijava je istekla."], ["forbidden", ""], ["notFound", "Kolegij ili grupa nije pronađena."], ["invalid", "Poslužitelj nije prihvatio objavu."]] as const)("%s after an unproven answer also says that the outcome is not known, and keeps the text", async (kind, first) => {
    const s = setup({ post: async () => ({ kind, unconfirmed: true }) });
    const host = await mount(s.props);
    await fill(host);
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Objavi").click());
    const message = host.querySelector('[data-testid="objava-poruka"]')!;
    expect(message.textContent).toContain(first);
    expect(message.textContent).toContain("Nije poznato je li");
    expect(message.getAttribute("role")).toBe("alert");
    // A refused text goes back to the form; every other refusal stays on the preview.
    if (kind === "invalid") expect(field(host, "Naslov").value).toBe("Promjena termina");
    else expect(host.querySelector('[data-testid="objava-pregled-tekst"]')?.textContent).toBe("Predavanje je u srijedu.");
  });

  it.each([["forbidden", "Za ovaj kolegij ili grupu nemate pravo objavljivati."], ["notFound", "Kolegij ili grupa nije pronađena."], ["invalid", "Poslužitelj nije prihvatio objavu."]] as const)("says %s in words", async (kind, text) => {
    const s = setup({ post: async () => ({ kind }) });
    const host = await mount(s.props);
    await fill(host);
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Objavi").click());
    expect(host.querySelector('[data-testid="objava-poruka"]')?.textContent).toContain(text);
  });

  it("when the groups cannot be read only the whole course is offered, and it says why", async () => {
    const s = setup({ groups: null });
    const host = await mount(s.props);
    await act(async () => button(host, "Nova objava").click());
    expect(host.textContent).toContain("moguće objaviti samo za cijeli kolegij");
    expect([...field(host, "Kome se šalje").options].map((o) => o.textContent)).toEqual(["Cijeli kolegij"]);
  });

  it("goes back from the preview to the form with the text kept, and cancel closes without sending", async () => {
    const s = setup();
    const host = await mount(s.props);
    await fill(host);
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Natrag na uređivanje").click());
    expect(field(host, "Naslov").value).toBe("Promjena termina");
    await act(async () => button(host, "Odustani").click());
    expect(host.querySelector('[data-testid="objava-obrazac"]')).toBeNull();
    expect(s.post).not.toHaveBeenCalled();
  });
});

describe("Nova objava on a group's page", () => {
  it("is for that group only: the target is fixed, found by name, and the list shows it and the whole course", async () => {
    const s = setup({
      groupName: "Grupa A", post: async () => ({ kind: "posted", announcement: row(5, { groupId: G1 }) }),
      pages: [{ kind: "ready", page: { announcements: [row(1), row(2, { groupId: G1 }), row(3, { groupId: G2 })], nextBefore: null } }],
    });
    const host = await mount(s.props);
    expect([...host.querySelectorAll('[data-testid="objava"] h3')].map((e) => e.textContent)).toEqual(["Raniji naslov 1", "Raniji naslov 2"]);
    await fill(host);
    expect(host.querySelector('[data-testid="objava-cilj"]')?.textContent).toBe("Grupa A");
    expect(host.querySelector("select")).toBeNull();
    await act(async () => button(host, "Pregled").click());
    await act(async () => button(host, "Objavi").click());
    expect(s.post).toHaveBeenCalledWith(COURSE, { title: "Promjena termina", body: "Predavanje je u srijedu.", groupId: G1 }, new Set([row(1), row(2), row(3)].map((a) => a.announcementId)));
  });

  it("keeps a group composer disabled until the recipient has been resolved", async () => {
    const s = setup({ groupName: "Grupa B" });
    let resolve!: (groups: Group[]) => void;
    const pending = new Promise<Group[]>(done => { resolve = done; });
    const host = await mount({ ...s.props, port: { ...s.port, groups: () => pending } });
    expect(button(host, "Nova objava").disabled).toBe(true);
    expect(host.textContent).toContain("Učitavanje grupa");
    expect(s.read).not.toHaveBeenCalled();
    await act(async () => resolve(GROUPS));
    expect(button(host, "Nova objava").disabled).toBe(false);
    await act(async () => button(host, "Nova objava").click());
    expect(host.querySelector('[data-testid="objava-cilj"]')?.textContent).toBe("Grupa B");
    expect(s.post).not.toHaveBeenCalled();
  });

  it("never falls back to the whole course: a group the course does not have cannot be posted to", async () => {
    const s = setup({ groupName: "Nepoznata grupa" });
    const host = await mount(s.props);
    expect(button(host, "Nova objava").disabled).toBe(true);
    expect(host.textContent).toContain("Objava se ne može poslati.");
    expect(s.post).not.toHaveBeenCalled();
  });
});
