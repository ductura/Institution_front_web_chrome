// @vitest-environment jsdom
// "Prijavi problem" in the shell, from the opener to the answer, over a stand-in fetch. Invented texts only.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "../../../../locales/hr.ts";

vi.mock("next/navigation", () => ({ usePathname: () => "/student/moji-zadaci" }));

import ProblemReportHelp from "./ProblemReportHelp";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = messagesHr.support;
const DESCRIPTION = "Ogledni opis problema.";
const REFERENCE = "PR-0123456789";
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("the way in", () => {
  it("is in the help of the shell for everyone signed in, under no condition", () => {
    const shell = readFileSync(join(import.meta.dirname, "SignedInHost.tsx"), "utf8");
    const help = shell.slice(shell.indexOf("help={(linkClass, art)"), shell.indexOf("tools={<>"));
    expect(help).toMatch(/^help=\{\(linkClass, art\) => <>\{ended\s*\|\|\s*ownMain\s*\|\|\s*ownsSearch\s*\?\s*<AppearanceButton className=\{linkClass\}\s*\/>\s*:\s*null\}\s*<ProblemReportHelp triggerClass=\{linkClass\} art=\{art\} \/><\/>\}/);
  });
});

describe("ProblemReportHelp", () => {
  let root: Root;
  const send = vi.fn<typeof fetch>();
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  });
  beforeEach(() => {
    send.mockReset();
    vi.stubGlobal("fetch", send);
    root = createRoot(document.body.appendChild(document.createElement("main")));
    act(() => root.render(h(ProblemReportHelp, {})));
  });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  const settle = async () => { for (let i = 0; i < 20; i += 1) await act(async () => { await new Promise((done) => setTimeout(done, 0)); }); };
  const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const dialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");
  const field = () => document.querySelector("textarea")!;
  const open = () => act(() => button(t.open).click());
  const write = (text: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const press = async (label: string) => { act(() => button(label).click()); await settle(); };

  it("is one button at first, with the dialog closed", () => {
    expect(button(t.open).getAttribute("type")).toBe("button");
    expect(dialog()).toBeNull();
  });

  it("opens a dialog named by its title, with the first category chosen and what goes along listed", () => {
    open();
    const named = dialog()!.getAttribute("aria-labelledby");
    expect(document.getElementById(named!)?.textContent).toBe(t.title);
    expect(document.querySelector("legend")?.textContent).toBe(t.categoryLegend);
    const radios = [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios).toHaveLength(3);
    expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(["technical"]);
    expect(field().labels?.[0]?.textContent).toContain(t.description);
    const hint = field().getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)?.textContent).join(" ");
    expect(hint).toContain(t.counter.replace("{n}", "0").replace("{max}", "1000"));
    for (const text of [t.attachedPage, t.attachedBrowser, t.noContent]) expect(dialog()!.textContent).toContain(text);
    expect(document.querySelectorAll("input:not([type=radio])")).toHaveLength(0);
  });

  it("sends nothing for an empty description and says why", async () => {
    open();
    await press(t.send);
    expect(send).not.toHaveBeenCalled();
    expect(dialog()!.textContent).toContain(t.check.empty);
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it("sends the chosen category once, shows the reference and is empty when opened again", async () => {
    send.mockImplementation(async () => answer(201, { reference: REFERENCE }));
    open();
    const other = document.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!;
    act(() => other.click());
    write(DESCRIPTION);
    act(() => { button(t.send).click(); button(t.send).click(); });
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
    expect(String(send.mock.calls[0]![0])).toMatch(/\/api\/v1\/support\/problem-report$/);
    expect(JSON.parse(String(send.mock.calls[0]![1]!.body))).toMatchObject({ category: other.value, description: DESCRIPTION, route: "/zadaci" });
    expect(dialog()!.textContent).toContain(REFERENCE);
    await press(t.close);
    expect(dialog()).toBeNull();
    open();
    expect(field().value).toBe("");
  });

  it.each([
    ["a lost connection", async () => { throw new TypeError("offline"); }],
    ["503", async () => answer(503, {})],
  ])("%s keeps the description, also over closing, and does not say it was not sent", async (_name, reply) => {
    send.mockImplementation(reply);
    open();
    write(DESCRIPTION);
    await press(t.send);
    const alert = dialog()!.querySelector('[role="alert"]')!.textContent!;
    expect(alert).toContain(t.keptLead);
    expect(alert).not.toMatch(/nije poslana/);
    await press(t.close);
    open();
    expect(field().value).toBe(DESCRIPTION);
    expect(button(t.retry).disabled).toBe(false);
  });

  it("a 401 says the report was not sent and keeps the description", async () => {
    send.mockImplementation(async () => answer(401, { error: "unauthenticated" }));
    open();
    write(DESCRIPTION);
    await press(t.send);
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toContain(t.failure.signedOut);
    expect(field().value).toBe(DESCRIPTION);
  });
});
