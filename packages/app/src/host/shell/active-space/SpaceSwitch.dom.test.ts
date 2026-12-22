// @vitest-environment jsdom
// ARH-B3 (O4): the switch shows only with more than one space; switching changes the menu and the
// start page; a direct link to a page of another space switches it.
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import type { SessionRole } from "../../../../../../src/client/api.ts";
import { navFor } from "../../../../../../src/components/shell/nav.ts";
import { signedInHome } from "../../../routes";
import { SPACE_KEY } from "./active-space";
import { SpaceSwitch } from "./SpaceSwitch";
import { useActiveSpace } from "./use-active-space";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const names = { teacher: "Nastavnik", student: "Student", admin: "Administrator" };
const OWNER = "teacher.ogledni";
const SLUG = "ogledni-fakultet";

let root: Root | null = null;
let host: HTMLElement | null = null;
const visited: string[] = [];
beforeEach(() => { window.localStorage.clear(); visited.length = 0; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

/** The shell in small: the router answers a step later, as next/navigation does. */
function Shell({ roles, start }: { roles: readonly SessionRole[]; start: string }) {
  const [route, setRoute] = useState(start);
  const { space, spaces, choose } = useActiveSpace(OWNER, roles, route, SLUG);
  const navigate = (to: string) => { visited.push(to); setTimeout(() => setRoute(to), 0); };
  return h("div", null,
    h("nav", null, space === null ? null : navFor(space).map((item) => h("a", { key: item.href, href: item.href }, item.label))),
    h(SpaceSwitch, { spaces, space, names, onChoose: (next) => { choose(next); navigate(signedInHome(next, SLUG)); } }),
    h("output", null, route));
}

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
async function mount(roles: readonly SessionRole[], start: string) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(h(Shell, { roles, start })));
  await flush();
}
const menu = () => [...host!.querySelectorAll("nav a")].map((a) => a.getAttribute("href"));
const buttons = () => [...host!.querySelectorAll<HTMLButtonElement>("[data-space-switch] button")];

it("shows no switch to a person with one role", async () => {
  await mount(["teacher"], "/nastavnik/moji-kolegiji");
  expect(host!.querySelector("[data-space-switch]")).toBeNull();
  expect(menu()).toContain("/nastavnik/brz-put");
});

it("shows the switch to a person with two roles; switching changes the menu and the start page", async () => {
  await mount(["teacher", "student"], "/nastavnik/moji-kolegiji");
  expect(buttons().map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([["Nastavnik", "true"], ["Student", "false"]]);
  expect(host!.querySelector("[data-space-switch] [role=group]")!.getAttribute("aria-label")).toBe("Aktivni prostor");
  expect(menu()).toContain("/nastavnik/brz-put");

  act(() => buttons()[1]!.click());
  await flush();
  expect(visited).toEqual([`/fakultet/${SLUG}/student/moji-zadaci`]);
  expect(host!.querySelector("output")!.textContent).toBe(`/fakultet/${SLUG}/student/moji-zadaci`);
  expect(menu()).toContain("/student/moji-radovi");
  expect(menu()).not.toContain("/nastavnik/brz-put");
  expect(buttons()[1]!.getAttribute("aria-pressed")).toBe("true");
  expect(window.localStorage.getItem(`${SPACE_KEY}:${OWNER}`)).toBe("student");
});

it("opens in the kept space next time", async () => {
  window.localStorage.setItem(`${SPACE_KEY}:${OWNER}`, "student");
  await mount(["teacher", "student"], "/profil");
  expect(menu()).toContain("/student/moji-radovi");
});

it("switches the space on a direct link to a page of the other space", async () => {
  await mount(["teacher", "student"], "/student/moji-radovi");
  expect(buttons()[1]!.getAttribute("aria-pressed")).toBe("true");
  expect(menu()).toContain("/student/moji-radovi");
  expect(window.localStorage.getItem(`${SPACE_KEY}:${OWNER}`)).toBe("student");
});
