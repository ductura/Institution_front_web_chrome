// @vitest-environment jsdom
import { act, createElement as h } from "react";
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
vi.mock("./ProfileFaceSettings", () => ({ ProfileFaceSettings: () => "Slika" }));
vi.mock("../../account/SecondFactorSettings", () => ({ SecondFactorSettings: () => "Potvrda" }));
vi.mock("../../shell/notifications/NotificationSettingsForm", () => ({ NotificationSettingsForm: () => "Obavijesti" }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let role: HostValue["role"];
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

async function mount(selected: HostValue["role"]) {
  role = selected;
  const host = document.createElement("main");
  document.body.append(host);
  const value = { role, base: "/aplikacija", page: { path: "/profil" } } as HostValue;
  root = createRoot(host);
  await act(async () => root.render(h(HostContext.Provider, { value }, h(ProfileSettings))));
  return host;
}

it("links each student preference to a distinct focus target without hiding sections", async () => {
  const host = await mount("student");
  const links = Array.from(host.querySelectorAll<HTMLAnchorElement>("nav a"));
  expect(links).toHaveLength(9);
  expect(new Set(links.map(a => a.hash)).size).toBe(9);
  for (const link of links) {
    const target = host.querySelector<HTMLElement>(link.hash)!;
    target.focus();
    expect(document.activeElement).toBe(target);
  }
  expect(host.querySelector("#postavke-prikazi")?.textContent).toContain("Prikazi");
  expect(host.querySelector("#postavke-obavijesti")?.textContent).toContain("Obavijesti");
  expect(host.querySelector("#postavke-kalendar")?.textContent).toContain("Kalendar");
  expect(host.textContent).not.toContain("Nastava");
});

it.each(["teacher", "admin"] as const)("keeps the %s profile and notification deep link unchanged", async selected => {
  const host = await mount(selected);
  expect(host.querySelector("nav")).toBeNull();
  expect(host.querySelectorAll("#postavke-obavijesti")).toHaveLength(1);
  expect(host.querySelector("#postavke-prikazi")).toBeNull();
  expect(host.textContent).not.toContain("Kalendar");
  expect(host.textContent?.includes("Nastava")).toBe(selected === "teacher");
});
