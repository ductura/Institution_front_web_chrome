// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import Rounds from "./Rounds";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => vi.fn());
// The person's date format is read once by the shell's store, not by this section: it stays out of the counted calls.
vi.mock("@/client/api", () => ({
  createApi: () => (id: string, ...rest: unknown[]) => id === "settings.personal.get" ? Promise.resolve({ ok: false, status: 401 }) : api(id, ...rest),
}));
const event = { kind: "submission", submissionId: "a", documentId: "doc", attempt: 1, revision: 3 } as const;
const pending = { ok: true, body: { submissionId: "a", revision: 3, acceptedAt: null } };
const accepted = { ok: true, body: { ...pending.body, acceptedAt: "2026-12-01T10:00:00Z" } };
function setup() {
  api.mockReset();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const click = async (label: string) => act(async () => {
    Array.from(host.querySelectorAll("button")).find(b => b.textContent?.startsWith(label))!.click();
  });
  const render = (teacher: boolean, events: Parameters<typeof Rounds>[0]["events"] = [event]) =>
    act(async () => root.render(createElement(Rounds, { events, teacher })));
  return { host, click, render, close: () => act(async () => { root.unmount(); host.remove(); }) };
}

it("requires a separate confirmation and shows the saved outcome to both roles", async () => {
  const { host, render, click, close } = setup();
  api.mockResolvedValueOnce(pending).mockResolvedValueOnce(accepted).mockResolvedValueOnce(accepted);
  await render(true);
  await click("Prihvati");
  await click("Odustani");
  expect(api).toHaveBeenCalledTimes(1);
  await click("Prihvati");
  await click("Potvrdi");
  expect(api).toHaveBeenLastCalledWith("work.submission-acceptance.put", {
    params: { documentId: "doc" }, query: undefined, body: { submissionId: "a" },
  });
  expect(host.textContent).toContain("Rad prihvaćen");
  await render(false);
  expect(host.textContent).toContain("Rad prihvaćen");
  expect(host.querySelector("button")).toBeNull();
  await close();
});

it("refuses stale receipts and removes the decision after withdrawal", async () => {
  const { host, render, click, close } = setup();
  api.mockResolvedValueOnce(pending).mockResolvedValueOnce({ ok: false, status: 409 }).mockResolvedValueOnce(accepted);
  await render(true);
  await click("Prihvati");
  await click("Potvrdi");
  expect(host.textContent).toContain("promijenila");
  await render(true, [{ ...event, submissionId: "b", attempt: 2 }]);
  expect(host.textContent).toContain("promijenila");
  await render(true, [event, { ...event, kind: "withdrawal" }]);
  expect(host.textContent).toBe("");
  await close();
});

it("lets students refresh without a write", async () => {
  const { host, render, click, close } = setup();
  api.mockResolvedValueOnce(pending).mockResolvedValueOnce(accepted);
  await render(false);
  expect(host.textContent).not.toContain("Prihvati");
  await click("Provjeri");
  expect(host.textContent).toContain("Rad prihvaćen");
  expect(api.mock.calls.every(([id]) => id === "work.submission-acceptance.get")).toBe(true);
  await close();
});

it("focuses cancellation first and lets Escape return to the same submission without a write", async () => {
  const { host, render, click, close } = setup();
  api.mockResolvedValueOnce(pending);
  await render(true);
  await click("Prihvati");
  expect(document.activeElement?.textContent).toBe("Odustani");
  const confirm = host.querySelector<HTMLButtonElement>("button[aria-describedby]")!;
  expect(document.getElementById(confirm.getAttribute("aria-describedby")!)?.textContent).toContain("Ocjena i mentorova suglasnost");
  confirm.focus();
  await act(async () => { confirm.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(document.activeElement?.textContent).toBe("Prihvati cijeli rad");
  expect(api).toHaveBeenCalledTimes(1);
  await close();
});

it("writes once on a double activation and only reads to reconcile a lost response", async () => {
  const { host, render, click, close } = setup();
  api.mockResolvedValueOnce(pending).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(accepted);
  await render(true);
  await click("Prihvati");
  const confirm = host.querySelector<HTMLButtonElement>("button[aria-describedby]")!;
  await act(async () => { confirm.click(); confirm.click(); });
  expect(host.textContent).toContain("Spremanje nije potvrđeno");
  expect(Array.from(host.querySelectorAll("button"), b => b.textContent)).toEqual(["Provjeri odluku"]);
  await click("Provjeri");
  expect(api.mock.calls.map(([id]) => id)).toEqual([
    "work.submission-acceptance.get", "work.submission-acceptance.put", "work.submission-acceptance.get",
  ]);
  expect(host.querySelector("time")?.dateTime).toBe(accepted.body.acceptedAt);
  await close();
});

it.each(["Europe/London", "America/New_York", "Pacific/Auckland"])("shows the time of acceptance in Zagreb on a device in %s", async (zone) => {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    const { host, render, close } = setup();
    api.mockResolvedValueOnce(accepted);
    await render(false);
    expect(host.querySelector("time")?.textContent).toBe("01.12.2026. u 11:00");
    await close();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});
