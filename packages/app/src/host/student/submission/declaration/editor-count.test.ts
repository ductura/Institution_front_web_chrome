// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { beforeSubmission, useDeclarationGate, type GateRead } from "../summary/declaration-gate";
import { ASSIGNMENT, CONFIRMED, DRAFT, gateServer } from "../summary/declaration-gate.fixture";
import { createStepPorts } from "./step-ports";
import { useDeclarationConfirm } from "./use-declaration-confirm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function useCount(id: string, read: GateRead) {
  const { gate } = useDeclarationGate(id, read, { observeChanges: true });
  return gate.kind === "loading" ? "?" : beforeSubmission(gate, 0).count;
}

it("refreshes only the current assignment's open counters on confirmation and statement edits, ignoring older reads", async () => {
  let saved = false;
  let puts = 0;
  let onReload!: () => void;
  const ports = createStepPorts(createApi({
    baseUrl: "https://ductura.example.invalid",
    fetchImpl: async (_, init) => {
      if (init?.method === "PUT") { saved = true; puts += 1; }
      return Response.json(saved ? CONFIRMED : DRAFT);
    },
  }));
  const current = gateServer(() => saved ? CONFIRMED : DRAFT);
  const other = gateServer(() => DRAFT);
  const offline = gateServer(() => saved ? "offline" : DRAFT);
  let release!: () => void;
  const delay = new Promise<void>((resolve) => { release = resolve; });
  const slow: GateRead = async (id) => {
    if (saved) return current.read(id);
    await delay;
    return { kind: "missing" };
  };
  function Editor() {
    const dialog = useDeclarationConfirm(ASSIGNMENT, current.read, vi.fn(), ports);
    onReload = dialog.reload;
    const counts = [
      useCount(ASSIGNMENT, current.read), useCount("00000000-0000-4000-8000-0000000000a2", other.read),
      useCount(ASSIGNMENT, slow), useCount(ASSIGNMENT, offline.read),
    ];
    return h("button", { disabled: !dialog.confirmable, onClick: () => void dialog.send(true) }, counts.join(","));
  }
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () => root.render(h(Editor)));
    expect(host.textContent).toBe("1,1,?,1");
    await act(async () => host.querySelector("button")!.click());
    expect(saved).toBe(true);
    expect(host.textContent).toBe("0,1,0,1");
    await act(async () => release());
    expect(host.textContent).toBe("0,1,0,1");
    expect(other.paths).toHaveLength(1);
    expect(offline.paths).toHaveLength(2);
    // StudentStatement has saved an edit as a draft and calls its onReload prop.
    saved = false;
    await act(async () => onReload());
    expect(host.textContent).toBe("1,1,1,1");
    expect(other.paths).toHaveLength(1);
    expect(offline.paths).toHaveLength(3);
    expect(puts).toBe(1);
  } finally {
    await act(async () => root.unmount());
  }
});
