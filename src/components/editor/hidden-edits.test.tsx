// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { LocalDocumentSaver } from "@/lib/journal/local-document-saver";
import { LocalDocumentProvider, useLocalEditor } from "./LocalDocument";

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
    window.dispatchEvent(new Event("pagehide"));
    expect(propose).toHaveBeenCalledTimes(2);
    await propose.mock.results[1]?.value;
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
