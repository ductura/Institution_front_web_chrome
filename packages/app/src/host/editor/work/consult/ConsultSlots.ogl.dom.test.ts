// @vitest-environment jsdom
// ED-OGL-18-ZAPISNICI: in the teacher's Konzultacije window (look="ogl") the slots are rows of the ogledni window,
// with the sample's buttons and no card; the student's list keeps its cards. All data is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createApi } from "../../../../../../../src/client/api";
import { oglStyles } from "@/components/editor/ogl-dialog/parts";

import { ConsultSlots } from "./ConsultSlots";
import baseStyles from "./Consult.module.css";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SLOT = {
  id: "3c9d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f", startsAt: "2026-12-03T10:00:00.000Z", proposedAt: "2026-11-28T09:00:00.000Z",
  state: "requested", topic: "Ogledna tema termina", closing: null, preparation: null,
};
const call = createApi({
  baseUrl: "https://ductura.example.invalid",
  fetchImpl: async () => new Response(JSON.stringify({ slots: [SLOT] }), { status: 200, headers: { "content-type": "application/json" } }),
});

describe("ConsultSlots look=ogl", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const mount = async (props: { role: "teacher" | "student"; look?: "ogl" }) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(ConsultSlots, { documentId: "izmisljeni-rad-0004", call, ...props })); });
    return host;
  };

  it("draws the teacher's slots as window rows with the sample's buttons and no card", async () => {
    const host = await mount({ role: "teacher", look: "ogl" });
    expect(host.textContent).toContain("Ogledna tema termina");
    expect(host.querySelector(`.${baseStyles.card}, .${baseStyles.item}`)).toBeNull();
    const buttons = [...host.querySelectorAll("button")];
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect([oglStyles.primary, oglStyles.soft, oglStyles.quiet].some((c) => c !== undefined && b.classList.contains(c))).toBe(true);
  });

  it("opens the counter-proposal as the sample's field and foot, still without a card", async () => {
    const host = await mount({ role: "teacher", look: "ogl" });
    const propose = [...host.querySelectorAll("button")].find((b) => b.classList.contains(oglStyles.soft ?? ""));
    await act(async () => { propose?.click(); });
    expect(host.querySelector(`.${oglStyles.field} input[type="datetime-local"]`)).not.toBeNull();
    expect(host.querySelector(`.${oglStyles.foot}`)).not.toBeNull();
    expect(host.querySelector(`.${baseStyles.card}`)).toBeNull();
  });

  it("keeps the student's list as it was, even when asked for the ogl look", async () => {
    const host = await mount({ role: "student", look: "ogl" });
    expect(host.querySelector(`.${baseStyles.card}`)).not.toBeNull();
    expect(host.querySelector(`.${baseStyles.item}`)).not.toBeNull();
  });
});
