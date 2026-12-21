// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SaveStateName } from "@ductura/ui";

import StatusBarLive from "../StatusBarLive";
import { SaveChipMirror, useSaveChip } from "../save-chip";
import { SaveStateMirror, useSaveStateShown } from "./save-state-store";
import { SaveStateDialog } from "./SaveStateDialog";
import { saveStateHr as t } from "./save-state-view";

const read = vi.hoisted(() => ({ phase: "ready", state: "SYNCED" as SaveStateName, receiptVerified: true }));
vi.mock("../LocalDocument", () => ({
  useLocalSaveRead: () => read,
  useLocalStatus: () => ({ loading: false, words: 0 }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function OpenDialog() {
  const shown = useSaveStateShown();
  return shown && <SaveStateDialog shown={shown} onClose={() => {}} />;
}

it("waits for the local write before showing or announcing device confirmation", () => {
  const show = (state: SaveStateName, online = true) => {
    read.state = state;
    act(() => root.render(<><StatusBarLive evidence online={online} /><OpenDialog /></>));
    return document.querySelector("dialog")!.textContent;
  };
  const said = () => host.querySelector('[role="status"]')!.textContent;
  expect(show("SYNCED")).toContain(t.levels.server.title);
  for (const state of ["EDITING", "SAVING_LOCAL"] as const) {
    const text = show(state);
    expect(text).not.toContain(t.levels.device.body);
    expect(text).toContain("Pričekaj");
    expect(said()).toBe("");
  }
  expect(show("LOCAL_DURABLE")).toContain(t.levels.device.body);
  expect(said()).toBe("Spremljeno na uređaju.");
  expect(show("EDITING", false)).toContain(t.levels.offline.title);
  expect(show("SAVING_LOCAL")).not.toContain(t.levels.device.body);
  expect(show("ERROR")).toContain(t.levels.error.body);
});

function Mirrors({ name }: { name: "device" | "server" | "error" }) {
  return <><SaveChipMirror text={name} dot="local" /><SaveStateMirror level={name} blocked={false} /></>;
}

function Summary() {
  const chip = useSaveChip();
  const shown = useSaveStateShown();
  return <>{chip?.text}/{shown?.level}</>;
}

it("updates and unmounts only the owning status bar during a workspace switch", () => {
  const show = (older: "device" | "error" | null, newer: boolean) => {
    act(() => root.render(<StrictMode>
      {older && <Mirrors name={older} />}
      {newer && <Mirrors name="server" />}
      <Summary />
    </StrictMode>));
    return host.textContent;
  };
  expect(show("device", false)).toBe("device/device");
  expect(show("device", true)).toBe("server/server");
  expect(show("error", true)).toBe("server/server");
  expect(show("error", false)).toBe("error/error");
  expect(show("error", true)).toBe("server/server");
  expect(show(null, true)).toBe("server/server");
  expect(show(null, false)).toBe("/");
});
