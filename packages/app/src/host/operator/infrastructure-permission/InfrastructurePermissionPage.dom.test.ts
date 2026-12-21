// @vitest-environment jsdom
// OPER-INFRA-DODJELA as it runs in the browser: react-dom/client over an invented source (contract vectors only).
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { barFor, INFRASTRUCTURE, INFRASTRUCTURE_PERMISSION, NO_ACCESS, PAGES, resolve, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { bodyOf } from "../app-switch/fixtures";
import InfrastructurePermissionPage from "./InfrastructurePermissionPage";
import { infrastructurePermissionMessages as t } from "./messages.hr";
import type { ChangeAnswer, PermissionData, PermissionRead, PermissionSource } from "./read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

const LIST = () => bodyOf("ops.infrastructure-permissions.get", "list") as PermissionData;
const EMPTY = () => bodyOf("ops.infrastructure-permissions.get", "empty") as PermissionData;
const USER = "00000000-0000-4000-8000-00000000c0e1";

/** A source answering the reads in turn (the last repeats) and the changes with `answers`; it records every change. */
function source(reads: PermissionRead[], answers: ChangeAnswer[] = []) {
  const asked: { change: "grant" | "revoke"; userId: string }[] = [];
  let r = 0;
  let a = 0;
  const next = () => answers[Math.min(a++, answers.length - 1)] ?? { kind: "unconfirmed" as const };
  const value: PermissionSource = {
    read: vi.fn(async () => reads[Math.min(r++, reads.length - 1)]!),
    grant: vi.fn(async (userId: string) => { asked.push({ change: "grant", userId }); return next(); }),
    revoke: vi.fn(async (userId: string) => { asked.push({ change: "revoke", userId }); return next(); }),
  };
  return { value, asked };
}

async function mount(from: PermissionSource) {
  const page = PAGES.find((p) => p.path === INFRASTRUCTURE_PERMISSION) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(InfrastructurePermissionPage, { source: from })));
  });
  await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
});

const text = () => host!.textContent ?? "";
const buttonNamed = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const dialog = () => host!.querySelector("dialog");
const confirmButton = () => host!.querySelector<HTMLButtonElement>('[data-e2="infra-permission-confirm"]')!;
const field = () => host!.querySelector<HTMLInputElement>('[data-e2="infra-permission-user"]')!;
const click = async (element: HTMLElement | null | undefined) => { await act(async () => { element!.click(); }); await settle(); };
const type = async (element: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Dopuštenje „infrastruktura” (OPER-INFRA-DODJELA)", () => {
  it("opens for the platform's operator alone, not the faculty's administrator, a teacher, a student or no account", () => {
    expect(resolve(INFRASTRUCTURE_PERMISSION, null, ["operator"])).toMatchObject({ kind: "page", page: { path: INFRASTRUCTURE_PERMISSION, current: INFRASTRUCTURE } });
    expect(resolve(INFRASTRUCTURE_PERMISSION, "teacher", ["teacher", "operator"])).toMatchObject({ kind: "page", page: { path: INFRASTRUCTURE_PERMISSION } });
    for (const [role, accounts] of [["admin", ["institution_admin"]], ["teacher", ["teacher"]], ["student", ["student"]], [null, ["network_engineer"]], [null, ["app_admin"]], [null, []]] as const) {
      expect(resolve(INFRASTRUCTURE_PERMISSION, role, accounts)).toEqual({ kind: "redirect", to: NO_ACCESS });
    }
    expect(barFor(INFRASTRUCTURE_PERMISSION, null, ["operator"])).toBe("operator");
  });

  it("lists the grants with whether each acts, the log, and a revoke for each grant", async () => {
    const data = LIST();
    await mount(source([{ kind: "ready", data }]).value);
    for (const grant of data.grants) expect(text()).toContain(grant.userId);
    for (const event of data.events) expect(text()).toContain(event.operatorId);
    expect(host!.querySelectorAll('[data-e2="infra-permission-revoke"]')).toHaveLength(data.grants.length);
    if (data.grants.some((grant) => !grant.inForce)) expect(text()).toContain(t.inForce.no);
    await audit();
  });

  it("says an empty list is empty, a refusal is refused and a failed read offers a retry; none of them offers a grant", async () => {
    await mount(source([{ kind: "ready", data: EMPTY() }]).value);
    expect(text()).toContain(t.grantsEmpty);
    expect(text()).toContain(t.eventsEmpty);
    act(() => root?.unmount()); host?.remove();
    await mount(source([{ kind: "forbidden" }]).value);
    expect(text()).toContain(t.forbidden);
    expect(buttonNamed(t.actions.grant)).toBeUndefined();
    act(() => root?.unmount()); host?.remove();
    const from = source([{ kind: "unavailable" }, { kind: "ready", data: EMPTY() }]);
    await mount(from.value);
    expect(text()).toContain(t.unavailable);
    expect(buttonNamed(t.actions.grant)).toBeUndefined();
    await click(buttonNamed(t.retry));
    expect(from.value.read).toHaveBeenCalledTimes(2);
    expect(text()).toContain(t.grantsEmpty);
  });

  it("refuses a bad id before the server is asked, then grants only after the confirmation and reads again", async () => {
    const from = source([{ kind: "ready", data: EMPTY() }, { kind: "ready", data: LIST() }], [{ kind: "confirmed", change: "grant", userId: USER, changed: true }]);
    await mount(from.value);
    await type(field(), "račun-123");
    await click(buttonNamed(t.actions.grant));
    expect(text()).toContain(t.invalidUser);
    expect(dialog()).toBeNull();
    await type(field(), `  ${USER.toUpperCase()} `);
    await click(buttonNamed(t.actions.grant));
    expect(dialog()?.textContent).toContain(t.dialog.grantTitle);
    expect(dialog()?.textContent).toContain(USER);
    expect(from.asked).toEqual([]);
    await audit();
    await click(confirmButton());
    expect(from.asked).toEqual([{ change: "grant", userId: USER }]);
    expect(dialog()).toBeNull();
    expect(text()).toContain(t.saved.granted.replace("{user}", USER));
    expect(field().value).toBe("");
    expect(from.value.read).toHaveBeenCalledTimes(2);
    expect(text()).toContain(LIST().grants[0]!.userId);
  });

  it("cancelling the dialog sends nothing", async () => {
    const from = source([{ kind: "ready", data: LIST() }]);
    await mount(from.value);
    await click(host!.querySelector<HTMLButtonElement>('[data-e2="infra-permission-revoke"]'));
    expect(dialog()?.textContent).toContain(t.dialog.revokeTitle);
    await click(buttonNamed(t.dialog.cancel));
    expect(dialog()).toBeNull();
    expect(from.asked).toEqual([]);
  });

  it("revokes after the confirmation; a refusal or no confirmation keeps the dialog open and nothing reads as done", async () => {
    const first = LIST().grants[0]!;
    const from = source([{ kind: "ready", data: LIST() }], [{ kind: "refused", reason: "notFound" }, { kind: "unconfirmed" }, { kind: "confirmed", change: "revoke", userId: first.userId, changed: true }]);
    await mount(from.value);
    await click(host!.querySelector<HTMLButtonElement>('[data-e2="infra-permission-revoke"]'));
    expect(dialog()?.textContent).toContain(first.userId);
    await click(confirmButton());
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(t.refused.notFound);
    await click(confirmButton());
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(t.unconfirmed);
    expect(text()).not.toContain(t.saved.revoked.replace("{user}", first.userId));
    await click(confirmButton());
    expect(from.asked).toEqual([1, 2, 3].map(() => ({ change: "revoke", userId: first.userId })));
    expect(dialog()).toBeNull();
    expect(text()).toContain(t.saved.revoked.replace("{user}", first.userId));
  });

  it("shows the server's refusal of an account that may not hold the grant", async () => {
    const from = source([{ kind: "ready", data: EMPTY() }], [{ kind: "refused", reason: "notEligible" }]);
    await mount(from.value);
    await type(field(), USER);
    await click(buttonNamed(t.actions.grant));
    await click(confirmButton());
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(t.refused.notEligible);
  });

  it("says the list may be old when the read after a change fails, with a read again", async () => {
    const from = source([{ kind: "ready", data: EMPTY() }, { kind: "unavailable" }, { kind: "ready", data: LIST() }], [{ kind: "confirmed", change: "grant", userId: USER, changed: false }]);
    await mount(from.value);
    await type(field(), USER);
    await click(buttonNamed(t.actions.grant));
    await click(confirmButton());
    expect(text()).toContain(t.saved.alreadyGranted.replace("{user}", USER));
    expect(text()).toContain(t.stale);
    await click(buttonNamed(t.reread));
    expect(text()).not.toContain(t.stale);
  });
});
