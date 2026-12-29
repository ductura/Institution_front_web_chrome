// @vitest-environment jsdom
// ED-D-PRIHVATI-b (prototype assist2.js 49-52, 115-116): a proofreading answer as separate changes, decided one
// by one or all at once. Every sentence is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { assistantChatHr } from "./messages.hr";
import { ProofreadAnswer } from "./ProofreadAnswer";
import styles from "./AssistantChat.module.css";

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
    expect(host.querySelector("[data-proofread-source]")).toBeNull();
    expect(host.querySelectorAll("button")).toHaveLength(0);
  });

  it.each([false, true])("names the source of each proposed edit, including read-only %s", (readOnly) => {
    const host = mount(SENT, ANSWER, readOnly);
    const labels = [...host.querySelectorAll<HTMLElement>("[data-change] [data-proofread-source]")];
    expect(new Set(labels.map((label) => label.id)).size).toBe(2);
    for (const label of labels) {
      expect(label.textContent).toContain("Prijedlog AI pomoćnika");
      expect(label.closest("ins,del")).toBeNull();
      const buttons = label.closest("[data-change]")!.querySelectorAll("button");
      expect(buttons).toHaveLength(readOnly ? 0 : 2);
      for (const button of buttons) expect(button.getAttribute("aria-describedby")).toBe(label.id);
    }
    expect(host.querySelectorAll("[data-proofread-source]")).toHaveLength(2);
  });

  it("offers no decisions when the work is read only", () => {
    const host = mount(SENT, ANSWER, true);
    expect(host.querySelectorAll("[data-change]")).toHaveLength(2);
    expect(host.querySelectorAll("button")).toHaveLength(0);
  });

  it("keeps the same hooks when the answer stops or starts having changes", () => {
    const host = mount(SENT, ANSWER);
    act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: SENT, readOnly: false })));
    expect(host.querySelector("[data-proofread-none]")).not.toBeNull();
    act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: ANSWER, readOnly: false })));
    expect(host.querySelectorAll("[data-change]")).toHaveLength(2);
  });

  describe("putting the accepted changes into the work", () => {
    type Answer = { outcome: "inserted" | "failed" | "changed" | "nothing"; count: number };
    const mountInsert = (onInsert: () => Promise<Answer>) => {
      const host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: ANSWER, readOnly: false, onInsert })));
      click(button(host, t.acceptAll));
      return host;
    };
    const insertButton = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!;

    it.each(["inserted", "failed", "changed"] as const)("keeps the submitted choices during a pending %s answer", async (outcome) => {
      let finish!: (a: Answer) => void;
      const host = mountInsert(() => new Promise<Answer>((resolve) => { finish = resolve; }));
      const reject = host.querySelector<HTMLButtonElement>(`[data-change="0"] button[title="${t.reject}"]`)!;
      const all = button(host, t.rejectAll);
      // The second click can arrive before the first render of disabled controls.
      act(() => { insertButton(host).click(); reject.click(); all.click(); });
      expect([...host.querySelectorAll("button")].every((b) => b.disabled)).toBe(true);
      expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 2, 0));
      click(reject);
      click(all);
      await act(async () => { finish({ outcome, count: outcome === "inserted" ? 2 : 0 }); });
      expect(host.querySelectorAll(`[data-change].${styles.hkOk}`)).toHaveLength(2);
      if (outcome === "inserted") {
        expect(host.querySelector("button")).toBeNull();
        expect(host.querySelectorAll("[data-proofread-source]")).toHaveLength(2);
        expect(host.querySelector("[data-proofread-done]")?.textContent).toBe(t.inserted(2));
      } else {
        expect([...host.querySelectorAll("button")].every((b) => !b.disabled)).toBe(true);
        click(reject);
        expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 1, 1));
      }
    });

    it("uses the last choice even before React re-renders the insert button", async () => {
      let calls = 0;
      const host = mountInsert(async () => { calls++; return { outcome: "inserted", count: 2 }; });
      await act(async () => { button(host, t.rejectAll).click(); insertButton(host).click(); });
      expect(calls).toBe(0);
      expect(host.querySelector('[role="status"]')?.textContent).toBe(t.count(2, 0, 2));
      expect(insertButton(host).disabled).toBe(true);
    });

    it("a quick double click while the first call waits sends one request", async () => {
      let finish: (a: Answer) => void = () => {};
      const calls: number[] = [];
      const host = mountInsert(() => { calls.push(1); return new Promise<Answer>((r) => { finish = r; }); });
      // Both clicks land before React re-renders the disabled button.
      act(() => { insertButton(host).click(); insertButton(host).click(); });
      expect(calls).toHaveLength(1);
      expect(insertButton(host).disabled).toBe(true);
      expect(insertButton(host).getAttribute("aria-busy")).toBe("true");
      await act(async () => { finish({ outcome: "inserted", count: 2 }); });
      expect(calls).toHaveLength(1);
      expect(host.querySelector("[data-proofread-done]")?.textContent).toBe(t.inserted(2));
    });

    it("a request that throws unlocks the button and says it failed", async () => {
      let calls = 0;
      const host = mountInsert(async () => { calls += 1; throw new Error("mreža"); });
      await act(async () => { insertButton(host).click(); });
      expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.failed);
      expect(insertButton(host).disabled).toBe(false);
      expect(insertButton(host).getAttribute("aria-busy")).toBe("false");
      await act(async () => { insertButton(host).click(); });
      expect(calls).toBe(2);
    });
  });
});
