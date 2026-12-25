// @vitest-environment jsdom
// R-38: one press sends the shown words once; nothing is sent before it, and a failure never reads as sent.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { helpRequestHr as t } from "./help-request.messages.hr";
import { HelpRequest } from "./HelpRequest";
import type { SendOutcome } from "./prep-port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("the student tells the mentor they are stuck (R-38)", () => {
  let root: Root;
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });
  const show = (chapter: string | null, send: (text: string) => Promise<SendOutcome>) => act(() => root.render(h(HelpRequest, { chapter, send })));
  const mount = (chapter: string | null, send: (text: string) => Promise<SendOutcome>) => { root = createRoot(document.body.appendChild(document.createElement("div"))); show(chapter, send); };
  const button = () => document.querySelector("button")!;
  const press = () => act(async () => { button().click(); await Promise.resolve(); });

  it("sends exactly what is shown, once, and only on the press", async () => {
    const send = vi.fn(async (): Promise<SendOutcome> => "sent");
    mount("Metodologija", send);
    expect(document.querySelector("q")!.textContent).toBe("Zapelo mi je u poglavlju „Metodologija” i treba mi pomoć.");
    expect(send).not.toHaveBeenCalled();
    await press();
    await press();
    expect(send.mock.calls).toEqual([["Zapelo mi je u poglavlju „Metodologija” i treba mi pomoć."]]);
    expect(document.querySelector("[role=status]")!.textContent).toBe(t.sent);
    // Another chapter is another message.
    show("Rasprava", send);
    expect(document.querySelector("[role=status]")!.textContent).toBe("");
    await press();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each(["failed", "signedOut"] as const)("%s is said and can be tried again", async (outcome) => {
    const send = vi.fn(async (): Promise<SendOutcome> => outcome);
    mount(null, send);
    await press();
    expect(document.querySelector("[role=alert]")!.textContent).toBe(t[outcome]);
    expect(document.body.textContent).not.toContain(t.sent);
    await press();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("a very long heading is shortened, so the message always fits", () => {
    expect([...t.text("a".repeat(5000))].length).toBeLessThan(300);
  });
});
