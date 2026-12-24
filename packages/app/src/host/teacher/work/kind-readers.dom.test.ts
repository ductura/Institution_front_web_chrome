// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { SlidesOrWork } from "../slides/SlidesReview";
import { SheetOrWork } from "./sheet/SheetReview";
import { kindReaders } from "./kind-readers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const call = vi.hoisted(() => vi.fn());
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("@/client/api", async (original) => ({
  ...await original<typeof import("@/client/api")>(),
  createApi: () => call, goToSignIn: vi.fn(), SERVER_PREFIX: "/api/v1/", browserTransport: vi.fn(),
}));

const list = "work.versions.get";
const secondList = "work.versions-second.get";
const detail = "work.version.get";
const success = (body: unknown) => ({ ok: true, status: 200, body });
const versions = success({ versions: [{ kind: "checkpoint", revision: 3, savedMinute: "m" }], nextBeforeRevision: null });
const text = success({ document: "{}", revision: 3 });
beforeEach(() => {
  call.mockReset().mockImplementation(async (op: string) => op === list ? versions : text);
});

it("mounts the text immediately and reads the list and latest revision once for both format checks", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const read = kindReaders();
  const props = { documentId: "d", path: "/nastavnik/rad/d" };
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  call.mockImplementation(async (op: string) => { await waiting; return op === list ? versions : text; });
  try {
    await act(async () => root.render(h(SheetOrWork, { ...props, read: read.sheet,
      fallback: h(SlidesOrWork, { ...props, read: read.slides, fallback: "Rad" }) })));
    expect(host.textContent).toBe("Rad");
    await act(async () => release());
    expect(host.textContent).toBe("Rad");
    expect(call.mock.calls.map(([id]) => id)).toEqual([list, detail]);
  } finally { act(() => root.unmount()); }
});

it("isolates concurrent documents and separate openings of the same document", async () => {
  const first = kindReaders();
  const second = kindReaders();
  await Promise.all([first.sheet("a"), first.slides("a"), first.slides("b"), second.sheet("a")]);
  for (const id of [list, detail]) {
    expect(call.mock.calls.filter(([op]) => id === op).map(([, input]) => input.params.documentId).sort()).toEqual(["a", "a", "b"]);
  }
});

it.each([401, 404, 503])("drops a shared %i failure before a retry and does not cache success", async status => {
  const read = kindReaders();
  call.mockResolvedValueOnce({ ok: false, status });
  // Only a 503 can mean hidden names, so only then is the second list asked; here it is refused as well.
  if (status === 503) call.mockResolvedValueOnce({ ok: false, status });
  const denied = status === 401 ? "signedOut" : status === 404 ? "notFound" : null;
  expect(await Promise.all([read.sheet("d"), read.slides("d")])).toEqual([
    { kind: denied ?? "unknown" }, { kind: denied ?? "unavailable" },
  ]);
  expect(await read.sheet("d")).toEqual({ kind: "text" });
  call.mockResolvedValueOnce(versions).mockResolvedValueOnce(success({ revision: 3, document: "{}", documentKind: "slides" }));
  expect(await read.slides("d")).toMatchObject({ kind: "slides", revisions: [{ revision: 3 }] });
  expect(call.mock.calls.map(([id]) => id)).toEqual([list, ...(status === 503 ? [secondList] : []), list, detail, list, detail]);
});

it("reads the kind from the second list while names are hidden, though the submission has no time", async () => {
  call.mockImplementation(async (op: string) => op === list ? { ok: false, status: 503 }
    : op === secondList ? success({ versions: [{ kind: "submission", revision: 3, savedMinute: null, afterDeadline: null }], nextBeforeRevision: null })
      : success({ revision: 3, document: "{}", documentKind: "slides" }));
  expect(await kindReaders().slides("d")).toMatchObject({ kind: "slides", revisions: [{ revision: 3 }] });
  expect(call.mock.calls.map(([id]) => id)).toEqual([list, secondList, detail]);
});

it("does not reuse a failed detail or a list without revisions", async () => {
  const read = kindReaders();
  const both = () => Promise.all([read.sheet("d"), read.slides("d")]);
  call.mockResolvedValueOnce(versions).mockRejectedValueOnce(new Error("offline"));
  expect(await both()).toEqual([{ kind: "unknown" }, { kind: "unavailable" }]);
  call.mockResolvedValueOnce(success({ versions: [], nextBeforeRevision: null }));
  expect(await both()).toEqual([{ kind: "text" }, { kind: "text" }]);
  expect(await both()).toEqual([{ kind: "text" }, { kind: "text" }]);
  expect(call.mock.calls.map(([id]) => id)).toEqual([list, detail, list, list, detail]);
});
