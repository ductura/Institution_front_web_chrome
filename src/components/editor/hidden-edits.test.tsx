// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { LocalDocumentSaver } from "@/lib/journal/local-document-saver";
import { CURRENT_KEY } from "@/client/session-marks";
import { LocalDocumentProvider, useLocalEditor, useLocalKeptCopies } from "./LocalDocument";

/** False when the browser would ask before closing the page. */
const leaves = () => window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

it("does not ask before closing a sheet that holds only the template's skeleton, and asks once the author types", async () => {
  const root = createRoot(document.createElement("div"));
  const edited = vi.spyOn(LocalDocumentSaver.prototype, "propose").mockReturnValue(new Promise(() => {}));
  vi.stubGlobal("crypto", webcrypto);
  Object.defineProperty(navigator, "locks", { configurable: true, value: {
    request: async (_key: string, _opts: unknown, run: (lock: object) => Promise<void>) => run({}),
  } });
  let editor: ReturnType<typeof useLocalEditor> = null;
  function Probe() {
    editor = useLocalEditor();
    return null;
  }
  const skeleton = async () => [{ type: "paragraph", content: [{ type: "text", text: "Uvod" }] }];
  try {
    root.render(<LocalDocumentProvider scope={"b".repeat(64)} documentId="22222222-2222-4222-8222-222222222222" startContent={skeleton}>
      <Probe />
    </LocalDocumentProvider>);
    await vi.waitFor(() => expect(editor?.getText()).toBe("Uvod"));
    expect(leaves()).toBe(true);
    editor!.commands.insertContent("Moj");
    expect(leaves()).toBe(false);
    expect(edited).toHaveBeenCalled();
  } finally {
    root.unmount();
    Reflect.deleteProperty(navigator, "locks");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

it("proposes the last input delivered after the phone hides the sheet, before timers can run", async () => {
  const scope = "a".repeat(64);
  const id = "11111111-1111-4111-8111-111111111111";
  const root = createRoot(document.createElement("div"));
  const propose = vi.spyOn(LocalDocumentSaver.prototype, "propose");
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  vi.stubGlobal("crypto", webcrypto);
  Object.defineProperty(navigator, "locks", { configurable: true, value: {
    request: async (_key: string, _opts: unknown, run: (lock: object) => Promise<void>) => run({}),
  } });
  let editor: ReturnType<typeof useLocalEditor> = null;
  function Probe() {
    editor = useLocalEditor();
    return null;
  }
  try {
    root.render(<LocalDocumentProvider scope={scope} documentId={id}>
      <Probe />
    </LocalDocumentProvider>);
    await vi.waitFor(() => expect(editor?.isEditable).toBe(true));
    expect(leaves()).toBe(true); // nothing typed yet
    editor!.commands.insertContent("Moj");
    expect(propose).not.toHaveBeenCalled();
    visibility.mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(propose).toHaveBeenCalledTimes(1);
    editor!.commands.insertContent(" ra");
    editor!.commands.insertContent("d");
    await Promise.resolve();
    expect(propose).toHaveBeenCalledTimes(2);
    expect(propose.mock.calls[1]?.[0].nodes[0]).toMatchObject({ children: [{ text: "Moj rad" }] });
    // The write is only on its way: the browser asks before it closes the page.
    expect(leaves()).toBe(false);
    window.dispatchEvent(new Event("pagehide"));
    expect(propose).toHaveBeenCalledTimes(2);
    await propose.mock.results[1]?.value;
    expect(leaves()).toBe(true);
    const reopened = new AtomicDexieJournal(scope);
    try {
      const { snapshot } = await reopened.read(id);
      expect(snapshot?.document.nodes[0]).toMatchObject({ children: [{ text: "Moj rad" }] });
    } finally {
      reopened.close();
    }
  } finally {
    root.unmount();
    Reflect.deleteProperty(navigator, "locks");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

it("retires the device reader when another session takes over and changes it for a new journal of the same work", async () => {
  const root = createRoot(document.createElement("div"));
  vi.stubGlobal("crypto", webcrypto);
  Object.defineProperty(navigator, "locks", { configurable: true, value: {
    request: async (_key: string, _opts: unknown, run: (lock: object) => Promise<void>) => run({}),
  } });
  let read: ReturnType<typeof useLocalKeptCopies> = null;
  function Probe() {
    read = useLocalKeptCopies();
    return null;
  }
  const render = (person: string, at: number) => {
    root.render(<LocalDocumentProvider scope={person.repeat(64)} session={{ tag: person.repeat(32), at }} documentId="33333333-3333-4333-8333-333333333333">
      <Probe />
    </LocalDocumentProvider>);
  };
  try {
    render("c", 1);
    await vi.waitFor(() => expect(read).toBeTypeOf("function"));
    const first = read;
    localStorage.setItem(CURRENT_KEY, JSON.stringify({ tag: "d".repeat(32), at: 2 }));
    window.dispatchEvent(new Event("storage"));
    await vi.waitFor(() => expect(read).toBeNull());
    render("d", 2);
    await vi.waitFor(() => expect(read).toBeTypeOf("function"));
    expect(read).not.toBe(first);
  } finally {
    root.unmount();
    localStorage.removeItem(CURRENT_KEY);
    Reflect.deleteProperty(navigator, "locks");
    vi.unstubAllGlobals();
  }
});
