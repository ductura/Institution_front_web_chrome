// @vitest-environment jsdom
// ED-D-PRIHVATI-b (prototype assist2.js 49-52, 115-116): a proofreading answer as separate changes, decided one
// by one or all at once. Every sentence is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { assistantChatHr } from "./messages.hr";
import { ProofreadAnswer } from "./ProofreadAnswer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = assistantChatHr.proofread;
const SENT = "Grad je imao velik broj stanovnika koji su radili u luci.";
const ANSWER = "Grad je imao golem broj stanovnika koji su radili u lukama.";

describe("proofreading answer", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = (sent: string, answer: string, readOnly = false) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(h(ProofreadAnswer, { sent, answer, readOnly })));
    return host;
  };
  const click = (el: Element) => act(() => (el as HTMLElement).click());
  const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;

  it("shows each change with its old and new words and counts them", () => {
    const host = mount(SENT, ANSWER);
    const changes = host.querySelectorAll("[data-change]");
    expect(changes).toHaveLength(2);
    expect(changes[0]!.querySelector("del")?.textContent).toBe("velik");
    expect(changes[0]!.querySelector("ins")?.textContent).toBe("golem");
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 0, 0));
  });

  it("each button names the change it decides", () => {
    const labelsOf = (sent: string, answer: string) =>
      [...mount(sent, answer).querySelectorAll("[data-change] button")].map((b) => b.getAttribute("aria-label"));
    const replaced = labelsOf(SENT, ANSWER);
    expect(new Set(replaced).size).toBe(replaced.length);
    expect(replaced).toContain(`${t.accept}: velik → golem`);
    expect(replaced).toContain(`${t.reject}: velik → golem`);
    expect(labelsOf("Grad je imao broj.", "Grad imao broj.")).toContain(`${t.accept}: ${t.removal} je `);
    expect(labelsOf("Grad imao broj.", "Grad je imao broj.")).toContain(`${t.accept}: ${t.addition} je `);
  });

  it("accepts or rejects one change, and the same button again takes it back", () => {
    const host = mount(SENT, ANSWER);
    const [accept] = host.querySelectorAll(`[data-change="0"] button[title="${t.accept}"]`);
    click(accept!);
    expect(accept!.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 1, 0));
    click(host.querySelector(`[data-change="1"] button[title="${t.reject}"]`)!);
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 1, 1));
    click(accept!);
    expect(accept!.getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 0, 1));
  });

  it("accepts all and rejects all", () => {
    const host = mount(SENT, ANSWER);
    click(button(host, t.acceptAll));
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 2, 0));
    click(button(host, t.rejectAll));
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 0, 2));
  });

  it("names a change of spaces or line breaks instead of showing it empty", () => {
    const host = mount("Grad\nraste.", "Grad raste.");
    const changes = host.querySelectorAll("[data-change]");
    expect(changes).toHaveLength(1);
    expect(changes[0]!.querySelector("del")?.textContent).toBe(t.lineBreak);
    expect(changes[0]!.querySelector("ins")?.textContent).toBe(t.space);
  });

  it("says when there is nothing to correct", () => {
    const host = mount(SENT, SENT);
    expect(host.querySelector("[data-proofread-none]")?.textContent).toBe(t.none);
    expect(host.querySelectorAll("button")).toHaveLength(0);
  });

  it("offers no decisions when the work is read only", () => {
    const host = mount(SENT, ANSWER, true);
    expect(host.querySelectorAll("[data-change]")).toHaveLength(2);
    expect(host.querySelectorAll("button")).toHaveLength(0);
  });
});
