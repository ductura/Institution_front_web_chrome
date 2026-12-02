// @vitest-environment jsdom
// D16: after the submission the student no longer asks for consultations (mentor2); the list stays readable.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createApi } from "../../../../../../../src/client/api";

import { ConsultSlots } from "./ConsultSlots";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const call = createApi({
  baseUrl: "https://ductura.example.invalid",
  fetchImpl: async () => new Response(JSON.stringify({ slots: [] }), { status: 200, headers: { "content-type": "application/json" } }),
});

describe("ConsultSlots readOnly", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const mount = async (readOnly: boolean) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(ConsultSlots, { documentId: "izmisljeni-rad-0003", role: "student", call, readOnly })); });
    return host;
  };
  const hasRequest = (host: HTMLElement) => [...host.querySelectorAll("button")].some((b) => b.textContent === "Zatraži konzultacije");

  it("offers the request to a student of a work in progress", async () => {
    expect(hasRequest(await mount(false))).toBe(true);
  });
  it("hides the request once the work is submitted", async () => {
    expect(hasRequest(await mount(true))).toBe(false);
  });
});