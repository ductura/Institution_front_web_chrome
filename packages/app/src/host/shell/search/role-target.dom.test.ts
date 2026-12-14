// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { UsersPanel } from "../../institution/InstitutionPanels";
import { targetRoleItem } from "./role-target";

it("opens the selected user in an initially folded group, once and without a URL parameter", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const personId = "11111111-1111-4111-8111-111111111111";
  const name = { givenName: "Una", familyName: "Primjer" };
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    pending: [], confirmed: [{ personId, name, confirmedAt: "2026-12-01T10:00:00.000Z", forReview: false }],
  })));
  const first = document.createElement("div");
  const root = createRoot(first);
  const host = document.createElement("div");
  const url = location.href;
  try {
    targetRoleItem("user:" + personId);
    await act(async () => { root.render(createElement(UsersPanel)); });
    expect(location.href).toBe(url);
    expect(first.querySelector('button[aria-expanded=true]')).not.toBeNull();
    act(() => root.render(null));
    const second = createRoot(host);
    try {
      await act(async () => { second.render(createElement(UsersPanel)); });
      const field = host.querySelector("input[type=search]") as HTMLInputElement;
      expect(field.value).toBe("");
      await act(async () => { targetRoleItem("user:" + personId); });
      expect(field.value).toBe("Una Primjer");
      expect(host.querySelector('button[aria-expanded=true]')).not.toBeNull();
    } finally { act(() => second.unmount()); }
  } finally { act(() => root.unmount()); vi.unstubAllGlobals(); }
});
