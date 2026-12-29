// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SaveStateName } from "@ductura/ui";

import { formatDateTimeHr } from "../../../lib/i18n/hr";
import StatusBarLive from "../StatusBarLive";
import { SaveChipMirror, useSaveChip } from "../save-chip";
import { SaveStateMirror, useSaveStateShown } from "./save-state-store";
import { SaveStateDialog } from "./SaveStateDialog";
import { saveStateHr as t } from "./save-state-view";

const read = vi.hoisted(() => ({ phase: "ready", state: "SYNCED" as SaveStateName, receiptVerified: true, localOnError: false, confirmedAt: undefined as string | undefined }));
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
  read.phase = "ready";
  read.localOnError = false;
  read.confirmedAt = undefined;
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

it("shows device confirmation after the local write without announcing routine saves", () => {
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
  expect(said()).toBe("");
  expect(show("SYNCED")).toContain(t.levels.server.title);
  expect(said()).toBe("");
  expect(show("EDITING", false)).toContain(t.levels.offline.title);
  expect(show("SAVING_LOCAL")).not.toContain(t.levels.device.body);
  expect(show("ERROR")).toContain(t.levels.error.body);
});

it("keeps one region for conflicts, errors and recovery through consecutive edits", () => {
  const show = (state: SaveStateName, verified = true) => {
    read.state = state;
    act(() => root.render(<StatusBarLive evidence={verified} online />));
    return host.querySelector('[role="status"]')!;
  };
  const region = show("EDITING");
  expect(region.textContent).toBe("");
  expect(show("CONFLICT").textContent).toBe("Sukob: tekst ostaje na uređaju.");
  expect(show("SYNCED").textContent).toBe("Spremljeno na poslužitelju.");
  expect(show("EDITING").textContent).toBe("");
  expect(show("ERROR").textContent).toBe(t.levels.error.body);
  expect(show("SAVING_LOCAL").textContent).toBe("");
  expect(show("LOCAL_DURABLE").textContent).toBe("Spremljeno na uređaju.");
  expect(show("SYNCED").textContent).toBe("");
  expect(show("ERROR").textContent).toBe(t.levels.error.body);
  expect(show("SYNCED", false).textContent).toBe("Spremljeno na uređaju.");
  expect(show("SYNCED")).toBe(region);
  expect(region.textContent).toBe("");
});

it.each([["EDITING"], ["ERROR", "EDITING", "SAVING_LOCAL"], ["SYNCED", "SAVING_LOCAL"]] as const)(
  "announces a local write failure after %s without claiming durability", (...sequence) => {
    const show = (state: SaveStateName) => {
      read.state = state;
      act(() => root.render(<StatusBarLive evidence online />));
      return host.querySelector('[role="status"]')!.textContent;
    };
    for (const state of sequence) expect(show(state)).toBe("");
    expect(show("ERROR")).toBe(t.levels.error.body);
  },
);

it.each([true, false])("announces an initial refused send without repeating the sheet alert (confirmed copy: %s)", (confirmed) => {
  const show = (phase: string, state: SaveStateName) => {
    read.phase = phase;
    read.state = state;
    act(() => root.render(<StrictMode><StatusBarLive evidence online /></StrictMode>));
    return host.querySelector('[role="status"]')!.textContent;
  };
  expect(show("loading", "SYNCED")).toBe("");
  read.localOnError = confirmed;
  const expected = confirmed ? "Slanje je zaustavljeno. Tekst je na uređaju." : "";
  expect(show("ready", "ERROR")).toBe(expected);
  expect(show("ready", "ERROR")).toBe(expected);
  expect(show("ready", "SYNCED")).toBe("Spremljeno na poslužitelju.");
});

it("announces a late local confirmation even when a stopped recorder stays at ERROR", () => {
  const show = (phase: string, confirmed: boolean) => {
    read.phase = phase;
    read.state = "ERROR";
    read.localOnError = confirmed;
    act(() => root.render(<StatusBarLive evidence online />));
    return host.querySelector('[role="status"]')!;
  };
  const region = show("loading", false);
  expect(show("ready", false).textContent).toBe("");
  expect(show("ready", true)).toBe(region);
  expect(region.textContent).toBe("Slanje je zaustavljeno. Tekst je na uređaju.");
  const confirmation = region.firstChild;
  expect(show("ready", true).firstChild).toBe(confirmation);
  expect(show("ready", false).textContent).toBe(t.levels.error.body);
});

it("preserves the stopped-send announcement when the device copy is confirmed", () => {
  read.state = "SYNCING";
  act(() => root.render(<StatusBarLive evidence online />));
  read.state = "ERROR";
  read.localOnError = true;
  act(() => root.render(<StatusBarLive evidence online />));
  expect(host.querySelector('[role="status"]')!.textContent).toBe("Slanje je zaustavljeno. Tekst je na uređaju.");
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

it.each(["EDITING", "SAVING_LOCAL"] as const)("announces a disconnect during the first %s without claiming a completed write", (state) => {
  const show = (next: SaveStateName, online: boolean) => {
    read.state = next;
    act(() => root.render(<StatusBarLive evidence online={online} />));
    return host.querySelector('[role="status"]')!.textContent;
  };
  expect(show(state, true)).toBe("");
  const offline = "Izvan mreže. Tekst se sprema na uređaju.";
  expect(show("SYNCING", false)).toBe(offline);
  expect(show("EDITING", false)).toBe(offline);
  expect(show("SAVING_LOCAL", true)).toBe("");
  expect(show("LOCAL_DURABLE", false)).toBe(offline);
});

it("says when the server last confirmed the work: the open answer first, then the receipt that arrives here", () => {
  const show = (lastSignedAt?: string, online = true) => {
    act(() => root.render(<><StatusBarLive evidence online={online} lastSignedAt={lastSignedAt} /><OpenDialog /></>));
    return document.querySelector("dialog")!.textContent;
  };
  const line = (iso: string) => t.confirmed.replace("{when}", formatDateTimeHr(iso));
  const opened = "2026-11-20T09:41:00.000Z";
  const received = "2026-11-20T09:52:00.000Z";
  read.state = "LOCAL_DURABLE";
  expect(show()).not.toContain("Zadnja potvrda");
  expect(show(opened)).toContain(line(opened));
  read.confirmedAt = received;
  expect(show(opened)).toContain(line(received));
  // It stays while newer changes wait for the network.
  expect(show(opened, false)).toContain(line(received));
  expect(show(opened, false)).toContain(t.levels.offline.title);
  // An older receipt than the open answer (another device saved later) does not turn the time back.
  read.confirmedAt = opened;
  expect(show(received)).toContain(line(received));
});
