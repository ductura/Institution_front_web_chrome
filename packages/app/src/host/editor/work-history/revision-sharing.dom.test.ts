// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RevisionSharing } from "./RevisionSharing";
import { readRevisionShares, revokeRevisionShare, shareRevision } from "../../../../../../src/client/revision-shares";

vi.mock("../../../../../../src/client/api", () => ({ createApi: () => vi.fn() }));
vi.mock("../../../../../../src/client/revision-shares", () => ({
  readRevisionShares: vi.fn(), revokeRevisionShare: vi.fn(), shareRevision: vi.fn(),
}));

const teacher = { teacherId: "t1", name: "Ogledni nastavnik" };
const share = { teacherId: "t1", revision: 3, shareId: "s1" };
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
const render = (revision: number, allowNewShare = true) => act(async () => {
  root.render(h(RevisionSharing, { documentId: "work", revision, allowNewShare, key: revision }));
});

it("requires a named choice and a separate confirmation, then revokes the exact grant", async () => {
  vi.mocked(readRevisionShares).mockResolvedValueOnce({ kind: "ready", teachers: [teacher], shares: [] })
    .mockResolvedValueOnce({ kind: "ready", teachers: [teacher], shares: [share] })
    .mockResolvedValueOnce({ kind: "ready", teachers: [teacher], shares: [] });
  vi.mocked(shareRevision).mockResolvedValue({ kind: "shared", share });
  vi.mocked(revokeRevisionShare).mockResolvedValue({ kind: "revoked" });
  await render(3);
  const select = host.querySelector("select")!;
  expect(select.value).toBe("");
  expect(host.querySelector("button")).toBeNull();
  act(() => {
    select.value = teacher.teacherId;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(shareRevision).not.toHaveBeenCalled();
  expect(host.querySelector("button")?.textContent).toContain(teacher.name);
  await act(async () => host.querySelector("button")!.click());
  expect(shareRevision).toHaveBeenCalledWith(expect.any(Function), "work", { teacherId: "t1", revision: 3 });
  expect(host.querySelector('[role="status"]')?.textContent).toContain("Verzija 3");
  await act(async () => host.querySelector("button")!.click());
  expect(revokeRevisionShare).toHaveBeenCalledWith(expect.any(Function), "work", "s1");
  expect(host.querySelector('[role="status"]')).toBeNull();
});

it("forgets the selection on another revision and fails closed if access cannot be loaded", async () => {
  vi.mocked(readRevisionShares).mockResolvedValueOnce({ kind: "ready", teachers: [teacher], shares: [] })
    .mockResolvedValueOnce({ kind: "unavailable" });
  await render(3);
  const select = host.querySelector("select")!;
  act(() => {
    select.value = teacher.teacherId;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await render(4);
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
  expect(host.querySelector("select")).toBeNull();
  expect(host.textContent).not.toContain(teacher.name);
  expect(shareRevision).not.toHaveBeenCalled();
});

it("blocks both recipients whose displayed names are indistinguishable and allows a unique name", async () => {
  const second = { teacherId: "t2", name: "Ogledni  NASTAVNIK " };
  const unique = { teacherId: "t3", name: "Ogledna nastavnica" };
  vi.mocked(readRevisionShares).mockResolvedValue({ kind: "ready", teachers: [teacher, second, unique], shares: [] });
  vi.mocked(shareRevision).mockResolvedValue({ kind: "shared", share: { ...share, teacherId: unique.teacherId } });
  await render(3);
  const select = host.querySelector("select")!;
  expect([...select.options].filter(option => option.disabled).map(option => option.value)).toEqual(["t1", "t2"]);
  expect(host.querySelector('[role="status"]')?.textContent).toContain("istim prikazanim imenom");
  for (const id of ["t1", "t2"]) {
    act(() => {
      select.value = id;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(host.querySelector("button")).toBeNull();
  }
  expect(shareRevision).not.toHaveBeenCalled();
  act(() => {
    select.value = unique.teacherId;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => host.querySelector("button")!.click());
  expect(shareRevision).toHaveBeenCalledExactlyOnceWith(expect.any(Function), "work", { teacherId: unique.teacherId, revision: 3 });
});

it("distinguishes earlier grants for delisted recipients and revokes just the chosen one", async () => {
  const earlier = { teacherId: "t2", revision: 2, shareId: "s2" };
  vi.mocked(readRevisionShares).mockResolvedValueOnce({ kind: "ready", teachers: [], shares: [share, earlier] })
    .mockResolvedValueOnce({ kind: "ready", teachers: [], shares: [share] });
  vi.mocked(revokeRevisionShare).mockResolvedValue({ kind: "revoked" });
  await render(3);
  const states = [...host.querySelectorAll('[role="status"]')].map(node => node.textContent);
  expect(states).toEqual([
    expect.stringMatching(/verziju 3 .*t1.* više nije na popisu.*Pristup nije potvrđen/u),
    expect.stringMatching(/verziju 2 .*t2.* više nije na popisu.*Pristup nije potvrđen/u),
  ]);
  const buttons = [...host.querySelectorAll("button")];
  expect(new Set(buttons.map(button => button.textContent)).size).toBe(2);
  await act(async () => buttons.find(button => button.textContent?.includes("t2"))!.click());
  expect(revokeRevisionShare).toHaveBeenCalledExactlyOnceWith(expect.any(Function), "work", "s2");
  expect(host.querySelector('[role="status"]')?.textContent).toContain("t1");
  expect(host.textContent).not.toContain("t2");
});

it("keeps the existing grant revocable on a submitted revision and offers no new share", async () => {
  const second = { teacherId: "t2", name: "Ogledna nastavnica" };
  vi.mocked(readRevisionShares).mockResolvedValueOnce({ kind: "ready", teachers: [teacher, second], shares: [share] })
    .mockResolvedValueOnce({ kind: "ready", teachers: [teacher, second], shares: [] });
  vi.mocked(revokeRevisionShare).mockResolvedValue({ kind: "revoked" });
  await render(3, false);
  expect(host.querySelector("select")).toBeNull();
  const buttons = [...host.querySelectorAll("button")];
  expect(buttons.map(button => button.textContent)).toEqual([`Prekini dijeljenje s osobom ${teacher.name}`]);
  await act(async () => buttons[0]!.click());
  expect(revokeRevisionShare).toHaveBeenCalledExactlyOnceWith(expect.any(Function), "work", share.shareId);
  expect(shareRevision).not.toHaveBeenCalled();
  expect(host.querySelector("button")).toBeNull();
});

it("preserves the revoke action on 409 and refreshes the list without retrying the share", async () => {
  const second = { teacherId: "t2", name: "Ogledna nastavnica" };
  vi.mocked(readRevisionShares).mockResolvedValueOnce({ kind: "ready", teachers: [teacher, second], shares: [share] })
    .mockResolvedValueOnce({ kind: "ready", teachers: [teacher], shares: [share] })
    .mockResolvedValueOnce({ kind: "ready", teachers: [teacher], shares: [] });
  vi.mocked(shareRevision).mockResolvedValue({ kind: "rejected", code: "conflict" });
  vi.mocked(revokeRevisionShare).mockResolvedValue({ kind: "revoked" });
  await render(3);
  const button = (label: string) => [...host.querySelectorAll("button")].find(node => node.textContent?.startsWith(label));
  const select = host.querySelector("select")!;
  act(() => {
    select.value = second.teacherId;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => button("Podijeli")!.click());
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
  expect(button("Prekini")?.disabled).toBe(false);
  expect(button("Podijeli")?.disabled).toBe(true);
  await act(async () => button("Pokušaj ponovno")!.click());
  expect(readRevisionShares).toHaveBeenCalledTimes(2);
  expect(shareRevision).toHaveBeenCalledExactlyOnceWith(expect.any(Function), "work", { teacherId: second.teacherId, revision: 3 });
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(button("Podijeli")).toBeUndefined();
  await act(async () => button("Prekini")!.click());
  expect(revokeRevisionShare).toHaveBeenCalledExactlyOnceWith(expect.any(Function), "work", share.shareId);
});
