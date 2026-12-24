// @vitest-environment jsdom
// PIL-D3-NASTAVNIK: the history and the switch mounted beside the submissions table. Fake servers,
// invented data.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { fakeSubmissionsPort } from "../fake-port";
import TeacherSubmissions from "../TeacherSubmissions";
import { stubCall } from "../../../shared/api-call-stub";
import type { HistoryCall } from "./contract";
import { ASSIGNMENT, fakeHistoryServer, STUDENT } from "./fake-port";
import { historyMountText, historyText } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("TeacherSubmissions with the history", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async (props: Record<string, unknown>) => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(TeacherSubmissions, { port: fakeSubmissionsPort(), assignmentId: ASSIGNMENT, ...props })); });
    await act(async () => { await Promise.resolve(); });
  };
  const box = () => host.querySelector<HTMLInputElement>("input[type='checkbox']");

  it("shows the switch as the server holds it and saves a change on the server", async () => {
    const server = fakeHistoryServer();
    await mount({ history: server.call });
    expect(host.textContent).toContain(historyText.settingLabel);
    expect(box()?.checked).toBe(true);
    await act(async () => { box()?.click(); });
    await act(async () => { await Promise.resolve(); });
    expect(server.enabled()).toBe(false);
    expect(box()?.checked).toBe(false);
    expect(host.textContent).toContain(historyText.settingSaved);
  });

  it("opens one student's history with every version and the withdrawal, which stays in it", async () => {
    await mount({ history: fakeHistoryServer().call, names: { [STUDENT]: "Ogledna Studentica" } });
    const open = host.querySelector<HTMLButtonElement>(`button[aria-label='${historyMountText.openFor("Ogledna Studentica")}']`);
    expect(open).not.toBeNull();
    await act(async () => { open?.click(); });
    await act(async () => { await Promise.resolve(); });
    const text = host.textContent ?? "";
    expect(text).toContain(historyText.title);
    expect(text).toContain(historyText.withdrawn);
    expect(text).toContain(`${historyText.submitted} ${historyText.afterDeadline}`);
    expect(host.querySelectorAll(`section[aria-labelledby] ul[aria-label='${historyText.caption}'] > li[data-event]`)).toHaveLength(3);
  });

  it("a history without names lists the entries newest first, without a time, and says why (ARH-S8c)", async () => {
    const events = [{ kind: "submission", attempt: 1, revision: 7, submissionId: "00000000-0000-4000-8000-0000000000f1", receipt: null }, { kind: "withdrawal", attempt: 1, revision: 7, submissionId: "00000000-0000-4000-8000-0000000000f1", receipt: null }];
    const plain = fakeHistoryServer();
    const call = stubCall<HistoryCall>(async (id, input) => {
      if (id === "teacher.submission-history.get") return { ok: false, status: 503, code: "unavailable" };
      if (id === "teacher.submission-history-third.get") return { ok: true, status: 200, body: { withheld: true, events } };
      return plain.call(id, input as never) as never;
    });
    await mount({ history: call, names: { [STUDENT]: "Ogledna Studentica" } });
    await act(async () => { host.querySelector<HTMLButtonElement>(`button[aria-label='${historyMountText.openFor("Ogledna Studentica")}']`)?.click(); });
    await act(async () => { await Promise.resolve(); });
    const items = [...host.querySelectorAll(`ul[aria-label='${historyText.caption}'] > li[data-event]`)];
    expect(items.map((li) => li.getAttribute("data-event"))).toEqual(["withdrawal", "submission"]);
    expect(items[1]!.textContent).toContain(historyText.withheldMeta(1, 7));
    expect(items[1]!.textContent).not.toMatch(/20\d\d|nema/);
    expect(host.textContent).toContain(historyText.withheldNote);
  });

  it("without the history port the screen is as before", async () => {
    await mount({});
    expect(box()).toBeNull();
    expect(host.textContent).not.toContain(historyMountText.column);
  });
});
