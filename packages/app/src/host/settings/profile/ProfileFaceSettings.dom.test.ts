// @vitest-environment jsdom
// WEB-POSTAVKE-PROFIL in the browser: react-dom/client over invented answers; the state, the picture, the shell's hearing and axe.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { announceFace, FACE_EVENT } from "./own-face";
import { ProfileFaceSettings } from "./ProfileFaceSettings";
import { profileFaceMessages as t } from "./messages.hr";
import type { PhotoPort, PhotoRead, PhotoRemove, PhotoSave, ProfilePhoto } from "./photo";
import type { PresencePort, PresenceRead, PresenceSave, PresenceStatus } from "./presence";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PHOTO: ProfilePhoto = { url: `/api/v1/me/profile-photo/${"b".repeat(64)}`, updatedAt: "2026-12-01T10:00:00.000Z" };
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

function presenceFake(read: PresenceRead, save: (status: PresenceStatus | null) => PresenceSave = (status) => ({ kind: "saved", status })) {
  const saves: (PresenceStatus | null)[] = [];
  const port: PresencePort = { read: async () => read, save: async (status) => { saves.push(status); return save(status); } };
  return { port, saves };
}
function photoFake(read: PhotoRead, save: PhotoSave = { kind: "saved", photo: PHOTO }, remove: PhotoRemove = { kind: "removed" }) {
  const sent: string[] = [];
  let removed = 0;
  const port: PhotoPort = { read: async () => read, save: async (image) => { sent.push(image); return save; }, remove: async () => { removed += 1; return remove; } };
  return { port, sent, removed: () => removed };
}

async function mount(presence: PresencePort, photo: PhotoPort, compact = false) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(createElement(ProfileFaceSettings, { presence, photo, compact, initials:"OP" })));
  await flush();
}
const text = () => host?.textContent ?? "";
const button = (name: string) => {
  const found = [...host!.querySelectorAll("button")].find((b) => b.textContent === name);
  if (found === undefined) throw new Error(`no button ${name}`);
  return found;
};
const click = async (el: HTMLElement) => { act(() => { el.click(); }); await flush(); };
const select = () => host!.querySelector("select")!;
async function choosePerson(value: string) {
  const el = select();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function chooseFile(file: File) {
  const input = host!.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
}
const png = (size = 8) => new File([new Uint8Array(size).fill(1)], "slika.png", { type: "image/png" });
const submit = async (label: string) => { await click(button(label)); };

describe("Postavke profila: stanje", () => {
  it("prikazuje spremljeno stanje, sprema odabrano i javi ljusci tek nakon odgovora poslužitelja", async () => {
    const heard: unknown[] = [];
    const listen = (event: Event) => heard.push((event as CustomEvent).detail);
    window.addEventListener(FACE_EVENT, listen);
    const p = presenceFake({ kind: "ready", status: "busy" });
    await mount(p.port, photoFake({ kind: "ready", photo: null }).port);
    expect(select().value).toBe("busy");
    expect(button(t.status.save).disabled).toBe(true);
    await choosePerson("away");
    await submit(t.status.save);
    expect(p.saves).toEqual(["away"]);
    expect(text()).toContain(t.status.saved);
    expect(heard).toEqual([{ status: "away" }]);
    window.removeEventListener(FACE_EVENT, listen);
  });
  it("čuva odabir dok traje spremanje i briše potvrdu čim se odabir promijeni", async () => {
    let finish!: (answer: PresenceSave) => void;
    const pending = new Promise<PresenceSave>(resolve => { finish = resolve; });
    const p = presenceFake({ kind: "ready", status: null });
    await mount({ ...p.port, save: () => pending }, photoFake({ kind: "ready", photo: null }).port);
    await choosePerson("busy");
    await submit(t.status.save);
    expect(select().getAttribute("aria-disabled")).toBe("true");
    expect(text()).not.toContain(t.status.saved);
    await act(async () => finish({ kind: "saved", status: "busy" }));
    expect(text()).toContain(t.status.saved);
    await choosePerson("away");
    expect(text()).not.toContain(t.status.saved);
    expect(button(t.status.save).disabled).toBe(false);
    await choosePerson("busy");
    expect(button(t.status.save).disabled).toBe(true);
  });
  it("ponudi tri stanja i bez oznake; bez oznake sprema null", async () => {
    const p = presenceFake({ kind: "ready", status: "online" });
    await mount(p.port, photoFake({ kind: "ready", photo: null }).port);
    expect([...select().options].map((o) => o.textContent)).toEqual([t.status.options.none, "Na mreži", "Zauzet(a)", "Odsutan(na)"]);
    await choosePerson("none");
    await submit(t.status.save);
    expect(p.saves).toEqual([null]);
  });
  it("nepoznat ishod ne tvrdi da stanje ili slika nisu zapisani", async () => {
    await mount(presenceFake({ kind: "ready", status: null }, () => ({ kind: "unconfirmed" })).port, photoFake({ kind: "ready", photo: PHOTO }, undefined, { kind: "unconfirmed" }).port);
    await choosePerson("busy");
    await submit(t.status.save);
    expect(text()).toContain(t.status.unconfirmed);
    expect(text()).not.toContain(t.status.failed);
    await submit(t.photo.remove);
    expect(text()).toContain(t.photo.removeUnconfirmed);
    expect(text()).not.toContain(t.photo.removeFailed);
  });

  it("neuspjelo spremanje se ne prikazuje kao spremljeno i ne javlja ljusci", async () => {
    const heard: unknown[] = [];
    const listen = (event: Event) => heard.push((event as CustomEvent).detail);
    window.addEventListener(FACE_EVENT, listen);
    await mount(presenceFake({ kind: "ready", status: null }, () => ({ kind: "failed" })).port, photoFake({ kind: "ready", photo: null }).port);
    await choosePerson("busy");
    await submit(t.status.save);
    expect(text()).toContain(t.status.failed);
    expect(text()).not.toContain(t.status.saved);
    expect(heard).toEqual([]);
    expect(select().value).toBe("busy");
    await choosePerson("none");
    expect(text()).not.toContain(t.status.failed);
    expect(button(t.status.save).disabled).toBe(true);
    window.removeEventListener(FACE_EVENT, listen);
  });
  it("isteklu prijavu kaže riječima, a grešku čitanja prikazuje kao grešku s ponovnim pokušajem, ne kao prazno stanje", async () => {
    await mount(presenceFake({ kind: "signedOut" }).port, photoFake({ kind: "unavailable" }).port);
    expect(text()).toContain(t.status.signedOut);
    expect(text()).toContain(t.photo.unavailable);
    expect(host!.querySelector("select")).toBeNull();
    expect(button(t.photo.retry)).toBeTruthy();
  });
});

describe("Postavke profila: slika", () => {
  it("bez slike kaže da je nema; spremanje šalje base64 bajtova i javlja ljusci adresu poslužitelja", async () => {
    const heard: unknown[] = [];
    const listen = (event: Event) => heard.push((event as CustomEvent).detail);
    window.addEventListener(FACE_EVENT, listen);
    const f = photoFake({ kind: "ready", photo: null });
    await mount(presenceFake({ kind: "ready", status: null }).port, f.port);
    expect(text()).toContain(t.photo.empty);
    expect(host!.querySelector("img")).toBeNull();
    await chooseFile(png(3));
    await submit(t.photo.upload);
    expect(f.sent).toEqual([btoa("\u0001\u0001\u0001")]);
    expect(host!.querySelector("img")?.getAttribute("src")).toBe(PHOTO.url);
    expect(text()).toContain(t.photo.uploaded);
    expect(heard).toEqual([{ photo: PHOTO }]);
    window.removeEventListener(FACE_EVENT, listen);
  });
  it("datoteka koja nije PNG/JPEG ili je prevelika nikad ne ide na poslužitelj", async () => {
    const f = photoFake({ kind: "ready", photo: null });
    await mount(presenceFake({ kind: "ready", status: null }).port, f.port);
    await chooseFile(new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }));
    expect(text()).toContain(t.photo.notAnImage);
    await submit(t.photo.upload);
    expect(f.sent).toEqual([]);
    await chooseFile(png(2_097_153));
    expect(text()).toContain(t.photo.tooLarge);
    await submit(t.photo.upload);
    expect(f.sent).toEqual([]);
  });
  it("odbijanje poslužitelja i pad su zasebne poruke; slika ostaje kakva je bila", async () => {
    await mount(presenceFake({ kind: "ready", status: null }).port, photoFake({ kind: "ready", photo: null }, { kind: "refused" }).port);
    await chooseFile(png());
    await submit(t.photo.upload);
    expect(text()).toContain(t.photo.refused);
    expect(host!.querySelector("img")).toBeNull();
  });
  it("uklanja sliku tek kad poslužitelj potvrdi; pad uklanjanja ostavlja sliku", async () => {
    const heard: unknown[] = [];
    const listen = (event: Event) => heard.push((event as CustomEvent).detail);
    window.addEventListener(FACE_EVENT, listen);
    const failing = photoFake({ kind: "ready", photo: PHOTO }, undefined, { kind: "failed" });
    await mount(presenceFake({ kind: "ready", status: null }).port, failing.port);
    await submit(t.photo.remove);
    expect(text()).toContain(t.photo.removeFailed);
    expect(host!.querySelector("img")).not.toBeNull();
    expect(heard).toEqual([]);
    act(() => root?.unmount()); host?.remove();
    const ok = photoFake({ kind: "ready", photo: PHOTO });
    await mount(presenceFake({ kind: "ready", status: null }).port, ok.port);
    await submit(t.photo.remove);
    expect(ok.removed()).toBe(1);
    expect(host!.querySelector("img")).toBeNull();
    expect(text()).toContain(t.photo.removed);
    expect(heard).toEqual([{ photo: null }]);
    window.removeEventListener(FACE_EVENT, listen);
  });
  it("announceFace bez prozora ne puca", () => {
    expect(() => announceFace({ status: null })).not.toThrow();
  });
});

describe("Postavke profila: axe", () => {
  it("nema nalaza sa slikom, bez nje, s porukom i s greškom čitanja", async () => {
    const run = async () => (await axe.run(host!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((v) => v.id);
    await mount(presenceFake({ kind: "ready", status: "away" }).port, photoFake({ kind: "ready", photo: PHOTO }).port);
    expect(await run()).toEqual([]);
    await chooseFile(new File(["x"], "x.gif", { type: "image/gif" }));
    expect(await run()).toEqual([]);
    act(() => root?.unmount()); host?.remove();
    await mount(presenceFake({ kind: "ready", status: null }).port, photoFake({ kind: "ready", photo: null }).port);
    expect(await run()).toEqual([]);
    act(() => root?.unmount()); host?.remove();
    await mount(presenceFake({ kind: "unavailable" }).port, photoFake({ kind: "unavailable" }).port);
    expect(await run()).toEqual([]);
  });
});

it("keeps the compact status selection local until save and falls back to initials", async () => {
  const presence = presenceFake({kind:"ready",status:null});
  await mount(presence.port,photoFake({kind:"ready",photo:PHOTO}).port,true);
  act(()=>{host!.querySelector("img")!.dispatchEvent(new Event("error"));});
  expect(host!.querySelector("b")?.textContent).toBe("OP");
  expect(host!.querySelectorAll('input[type="radio"]')).toHaveLength(4);
  await click(host!.querySelector<HTMLInputElement>('input[value="busy"]')!);
  expect(presence.saves).toEqual([]);
  await submit(t.status.save);
  expect(presence.saves).toEqual(["busy"]);
});
