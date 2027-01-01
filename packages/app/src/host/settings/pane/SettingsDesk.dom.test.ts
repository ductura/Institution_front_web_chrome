// @vitest-environment jsdom
import { act, createElement as h, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ProfileSettings } from "../../../../app/(host)/profil/ProfileSettings";
import { HostContext, type HostValue } from "../../context";

vi.mock("../../../../../../src/client/api.ts", () => ({ readSession: async () => ({ kind: "signedIn", session: { role: role, displayName: "Ogledni profil" } }) }));
vi.mock("../region/RegionSettings", () => ({ RegionSettings: () => "Regija" }));
vi.mock("../views/ViewDefaultsSettings", () => ({ ViewDefaultsSettings: () => "Prikazi" }));
vi.mock("../teaching/TeachingDefaultsSettings", () => ({ TeachingDefaultsSettings: () => "Nastava" }));
vi.mock("../shortcuts/ShortcutsSettings", () => ({ ShortcutsSettings: () => "Prečaci" }));
vi.mock("../display/DisplaySettings", () => ({ DisplaySettings: () => "Izgled" }));
vi.mock("../calendar/CalendarFeedSettings", () => ({ CalendarFeedSettings: () => "Kalendar" }));
vi.mock("../profile/ProfileFaceSettings", () => ({ ProfileFaceSettings: () => "Slika" }));
vi.mock("../../account/SecondFactorSettings", () => ({ SecondFactorSettings: ({ onShown }: { onShown: (shown: boolean) => void }) => {
  useEffect(() => { onShown(secondFactor); }, [onShown]);
  return h("div", { id: "dvostruka-potvrda" }, "Potvrda");
} }));
vi.mock("../../shell/notifications/QuietHoursSettings", () => ({ QuietHoursSettings: () => "Tihi sati" }));
vi.mock("../../shell/notifications/DigestSettings", () => ({ DigestSettings: () => "Sažetak obavijesti" }));
vi.mock("../../shell/notifications/NotificationSettingsForm", () => ({ NotificationSettingsForm: () => "Obavijesti" }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let role: HostValue["role"];
let secondFactor = true;
afterEach(() => { secondFactor = true; history.replaceState(null, "", "/"); act(() => root.unmount()); document.body.replaceChildren(); });

async function mount(selected: HostValue["role"]) {
  role = selected;
  const host = document.createElement("main");
  document.body.append(host);
  const value = { role, base: "/aplikacija", page: { path: "/profil" } } as HostValue;
  root = createRoot(host);
  await act(async () => root.render(h(HostContext.Provider, { value }, h(ProfileSettings))));
  return host;
}

const names = (host: HTMLElement) => Array.from(host.querySelectorAll("nav a"), a => a.textContent);
const shown = (host: HTMLElement) => Array.from(host.querySelectorAll<HTMLElement>("[data-settings-section]")).filter(s => !s.hidden).map(s => s.id);
/** A link to a part of the page, as the browser follows it. */
async function follow(hash: string) {
  await act(async () => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await new Promise(resolve => requestAnimationFrame(resolve));
  });
}

it("leads the student from the index to each setting, shows it alone, keeps the others and gives it the focus", async () => {
  const host = await mount("student");
  const links = Array.from(host.querySelectorAll<HTMLAnchorElement>("nav a"));
  expect(links).toHaveLength(10);
  expect(new Set(links.map(a => a.hash)).size).toBe(10);
  expect(links.map(a => a.hash)).toEqual(expect.arrayContaining(["#sigurnost-podaci", "#pomoc-novosti"]));
  expect(shown(host)).toEqual(["postavke-ime"]);
  for (const link of links) {
    await follow(link.hash);
    const target = host.querySelector<HTMLElement>(link.hash)!;
    expect(shown(host)).toEqual([target.id]);
    expect(document.activeElement).toBe(target);
    expect(link.getAttribute("aria-current")).toBe("true");
    expect(host.querySelectorAll("nav [aria-current]")).toHaveLength(1);
  }
  expect(host.querySelector("#postavke-prikazi")?.textContent).toContain("Prikazi");
  expect(host.querySelector("#postavke-obavijesti")?.textContent).toContain("Obavijesti");
  expect(host.querySelector("#postavke-kalendar")?.textContent).toContain("Kalendar");
  expect(host.textContent).not.toContain("Nastava");
});

it.each(["teacher", "admin"] as const)("keeps the %s profile and opens the notification deep link", async selected => {
  history.replaceState(null, "", "/#postavke-obavijesti");
  const host = await mount(selected);
  expect(host.querySelectorAll("#postavke-obavijesti")).toHaveLength(1);
  expect(shown(host)).toEqual(["postavke-obavijesti"]);
  expect(host.textContent).not.toContain("Kalendar");
  expect(names(host)).not.toContain("Veza za kalendar");
  expect(host.textContent?.includes("Nastava")).toBe(selected === "teacher");
});

it("opens the section that holds an address inside it", async () => {
  history.replaceState(null, "", "/#dvostruka-potvrda");
  expect(shown(await mount("student"))).toEqual(["postavke-potvrda"]);
});

it("offers the second factor only to an account that has it", async () => {
  secondFactor = false;
  expect(names(await mount("student"))).not.toContain("Dvostruka potvrda");
});

it("on a phone returns from a setting to the index", async () => {
  const host = await mount("student");
  const desk = host.querySelector("nav")!.parentElement!;
  await follow("#postavke-izgled");
  expect(desk.hasAttribute("data-open")).toBe(true);
  const back = Array.from(host.querySelectorAll<HTMLAnchorElement>("a")).find(a => a.textContent === "Sve postavke")!;
  await follow(back.hash);
  expect(desk.hasAttribute("data-open")).toBe(false);
  expect(document.activeElement).toBe(host.querySelector("nav a"));
});

it("leaves an address outside the settings alone: the open setting and the focus stay", async () => {
  const host = await mount("student");
  await follow("#postavke-izgled");
  host.tabIndex = -1;
  host.focus();
  await follow("#sadrzaj");
  expect(shown(host)).toEqual(["postavke-izgled"]);
  expect(document.activeElement).toBe(host);
});

it.each(["before", "after"])("keeps skip-link focus when its hashchange arrives %s the next frame", async timing => {
  const host = await mount("student");
  host.id = "sadrzaj";
  host.tabIndex = -1;
  await act(async () => {
    // Follow both links in one frame, controlling when the browser reports the second change.
    history.replaceState(null, "", "/#postavke-izgled");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    history.replaceState(null, "", "/#sadrzaj");
    host.focus();
    if (timing === "before") window.dispatchEvent(new HashChangeEvent("hashchange"));
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (timing === "after") window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  expect(shown(host)).toEqual(["postavke-izgled"]);
  expect(document.activeElement).toBe(host);
});

it.each(["student","teacher","admin","operator","network_engineer","app_admin"] as const)("keeps inline forms mounted and isolates focus for %s", async selected => {
  const host = document.createElement("main");
  document.body.append(host);
  const role = selected==="student"||selected==="teacher"||selected==="admin" ? selected : null;
  const value: HostValue = {
    role, institution:null, base:"/aplikacija",
    accounts:selected==="operator"||selected==="network_engineer"||selected==="app_admin" ? [selected] : [],
    page:{path:"/profil",label:"Profil",kind:"pending",roles:[]},
  };
  root = createRoot(host);
  const show = async (section: string | null) => {
    await act(async () => root.render(h(HostContext.Provider,{value},
      h(ProfileSettings,{inline:{section,name:"Ogledni profil"}}))));
  };
  await show(null);
  const prepared = host.querySelectorAll("[inert]");
  expect(prepared).toHaveLength(2);
  for (const [index,id] of ["postavke-ime","postavke-prikazi"].entries()) {
    await show(id);
    expect(prepared[index]?.isConnected).toBe(true);
    expect(prepared[index]?.hasAttribute("inert")).toBe(false);
    expect(host.querySelectorAll("[inert]")).toHaveLength(1);
    expect(location.hash).toBe("");
  }
  await show("postavke-tisina");
  expect(host.textContent).toContain("Tihi sati");
  await show("postavke-sazetak");
  expect(host.textContent).toContain("Sažetak obavijesti");
  expect(host.textContent).not.toContain("Tihi sati");
  await show("postavke-precaci");
  expect(host.textContent).toContain("Prečaci");
  await show(null);
  expect(host.textContent).not.toContain("Prečaci");
  expect(host.querySelectorAll("[inert]")).toHaveLength(2);
});
