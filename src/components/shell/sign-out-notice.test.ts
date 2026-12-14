import { readFileSync } from "node:fs";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { messagesEn } from "../../lib/i18n/messages.en";
import { messagesHr } from "../../lib/i18n/messages.hr";
import { messagesHr as t } from "../../../locales/hr.ts";
import { leaveIfFollowRefused } from "../../client/api";
import { markSignOutIncomplete, SIGN_OUT_INCOMPLETE_KEY, takeSignOutIncomplete } from "../../client/signout-incomplete";

import { SignOutNoticeView } from "./SignOutNotice";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    keys: () => [...map.keys()],
  };
}

function eventDoc() {
  const target = new EventTarget();
  const fire = (effectiveDirective: string) => {
    const event = new Event("securitypolicyviolation");
    Object.defineProperty(event, "effectiveDirective", { value: effectiveDirective });
    target.dispatchEvent(event);
  };
  return { doc: { addEventListener: target.addEventListener.bind(target) as Document["addEventListener"] }, fire };
}

describe("sign-out notice on the public home (QA-ODJAVA)", () => {
  it("is shown only after the fallback left for the public home, and only once", () => {
    const storage = memoryStorage();
    expect(takeSignOutIncomplete(storage)).toBe(false);

    const { doc, fire } = eventDoc();
    const leave = vi.fn();
    leaveIfFollowRefused(doc, leave, () => {}, () => markSignOutIncomplete(storage));
    fire("script-src");
    expect(takeSignOutIncomplete(storage)).toBe(false);
    expect(leave).not.toHaveBeenCalled();

    fire("form-action");
    expect(leave).toHaveBeenCalledTimes(1);
    expect(storage.keys()).toEqual([SIGN_OUT_INCOMPLETE_KEY]);
    expect(takeSignOutIncomplete(storage)).toBe(true);
    expect(takeSignOutIncomplete(storage)).toBe(false);
    expect(storage.keys()).toEqual([]);
  });

  it("marks before it leaves, so the home finds the mark", () => {
    const order: string[] = [];
    const { doc, fire } = eventDoc();
    leaveIfFollowRefused(doc, () => order.push("leave"), () => {}, () => order.push("mark"));
    fire("form-action");
    expect(order).toEqual(["mark", "leave"]);
  });

  it("renders nothing without the mark", () => {
    expect(renderToStaticMarkup(createElement(SignOutNoticeView, { shown: false }))).toBe("");
  });

  it("says in Croatian that the AAI@EduHr sign-out was not completed and to close the browser, without inline style", () => {
    const html = renderToStaticMarkup(createElement(SignOutNoticeView, { shown: true }));
    expect(html).toContain('role="status"');
    expect(html).toContain(t.landing.signOutIncomplete.title);
    expect(html).toContain(t.landing.signOutIncomplete.body);
    expect(t.landing.signOutIncomplete.title).toContain("AAI@EduHr");
    expect(t.landing.signOutIncomplete.body).toMatch(/[Zz]atvorite/);
    expect(html).not.toMatch(/style=/);
    expect(messagesHr.landing.signOutIncomplete).toEqual(t.landing.signOutIncomplete);
    expect(messagesEn.landing.signOutIncomplete.title).toContain("AAI@EduHr");
  });

  it("survives storage that throws", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); }, removeItem: () => {} };
    expect(() => markSignOutIncomplete(broken)).not.toThrow();
    expect(takeSignOutIncomplete(broken)).toBe(false);
  });

  it("uses the host's current language for the incomplete provider notice", () => {
    const text = messagesEn.landing.signOutIncomplete;
    const html = renderToStaticMarkup(createElement(SignOutNoticeView, { shown: true, text }));
    expect(html).toContain(text.title);
    expect(html).toContain(text.body);
    expect(html).not.toContain(t.landing.signOutIncomplete.title);
  });

  it("styles the notice by classes only", () => {
    const css = readFileSync(new URL("./SignOutNotice.module.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.notice\s*\{/);
  });
});
