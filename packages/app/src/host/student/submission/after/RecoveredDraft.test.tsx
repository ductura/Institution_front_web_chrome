// @vitest-environment jsdom
import { createHash } from "node:crypto";

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { notePagePerson } from "@/client/page-person";
import { SESSION_END_CHANNEL } from "@/client/session-marks";
import { canonicalizeJcs } from "../../../../../../editor-core/src/document/forensics/jcs";
import { RecoveredDraft } from "./RecoveredDraft";

const { peekText, peekCopies, verified, evidence, journalRead, readSalvage, signedIn, readOwner } = vi.hoisted(() => ({
  verified: vi.fn(),
  evidence: vi.fn(),
  peekText: vi.fn(),
  peekCopies: vi.fn(),
  journalRead: vi.fn(),
  readSalvage: vi.fn(),
  signedIn: vi.fn(),
  readOwner: vi.fn(),
}));

vi.mock("@/lib/journal/atomic-dexie-journal", () => ({
  AtomicDexieJournal: class {
    static peekDocumentText = peekText;
    static peekCopies = peekCopies;
    readVerifiedWork = verified;
    readEvidence = evidence;
    read = journalRead;
    readSalvage = readSalvage;
    close() {}
  },
}));
vi.mock("@/components/editor/EditorPage.scope", () => ({ readJournalScope: readOwner }));
vi.mock("@/components/editor/conflict-resolution", () => ({
  documentText: (doc: { nodes: { children: { text: string }[] }[] }) => doc.nodes[0]?.children[0]?.text ?? "",
}));
vi.mock("../../../../../../editor-core/src/document/forensics/crypto", () => ({
  sha256WebCrypto: async (bytes: string) => createHash("sha256").update(bytes).digest("hex"),
}));

const PERSON = "a".repeat(64);
const OTHER = "b".repeat(64);
const DOCUMENT = "ogledni-rad";
const first = { schemaVersion: 1, nodes: [{ children: [{ text: "Potvrđeni nacrt." }] }] };
const later = { schemaVersion: 1, nodes: [{ children: [{ text: "Neslani lokalni nacrt." }] }] };
const artifactSha256 = createHash("sha256").update(canonicalizeJcs(first)).digest("hex");
const owner = { scope: PERSON, session: { tag: "same-session", at: 1 }, artifactSha256 };

describe("AR2.1-13 local recovery on the submitted work", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.clearAllMocks();
    notePagePerson(PERSON);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    signedIn.mockReturnValue({ kind: "scope", scope: PERSON, session: { tag: "same-session" } });
    readOwner.mockImplementation(async () => signedIn());
    peekText.mockResolvedValue({ held: true, undelivered: null });
    verified.mockResolvedValue(null);
    peekCopies.mockResolvedValue(false);
    journalRead.mockResolvedValue({ snapshot: { documentId: DOCUMENT, document: later }, pending: [{}] });
    readSalvage.mockResolvedValue([]);
  });

  afterEach(async () => {
    await act(() => root.unmount());
    host.remove();
    notePagePerson(null);
    vi.unstubAllGlobals();
  });

  const show = () => root.render(<RecoveredDraft owner={owner} documentId={DOCUMENT} title="Ogledni rad" />);

  it("reads only the owner and document of the confirmed submission and removes the text after an account switch", async () => {
    await act(show);
    expect(peekText).toHaveBeenCalledWith(PERSON, DOCUMENT);
    expect(journalRead).toHaveBeenCalledWith(DOCUMENT);
    expect(host.querySelector("details")?.textContent).toContain("Neslani lokalni nacrt.");
    await act(() => notePagePerson(OTHER));
    expect(host.querySelector("details")).toBeNull();
    expect(journalRead).toHaveBeenCalledTimes(1);
  });

  it("lets the submitted view render while the optional session lookup is unfinished", async () => {
    let resolveOwner!: (value: typeof owner) => void;
    const delayed = new Promise<typeof owner>((resolve) => { resolveOwner = resolve; });
    await act(() => root.render(<><p>Predani sadržaj.</p><RecoveredDraft owner={delayed} documentId={DOCUMENT} title="Ogledni rad" /></>));
    expect(host.textContent).toContain("Predani sadržaj.");
    expect(host.querySelector("details")).toBeNull();
    expect(journalRead).not.toHaveBeenCalled();
    await act(() => { resolveOwner(owner); });
    expect(host.querySelector("details")?.textContent).toContain("Neslani lokalni nacrt.");
  });

  it("removes the recovery text on cross-tab sign-out", async () => {
    await act(show);
    expect(host.querySelector("details")).not.toBeNull();
    const channel = new BroadcastChannel(SESSION_END_CHANNEL);
    try {
      channel.postMessage(owner.session.tag);
      await vi.waitFor(async () => {
        await act(async () => {});
        expect(host.querySelector("details")).toBeNull();
      });
    } finally {
      channel.close();
    }
  });

  it.each([
    { scope: OTHER, session: { tag: "same-session" } },
    { scope: PERSON, session: { tag: "different-session" } },
  ])("holds the journal closed for a mismatched account or session", async (who) => {
    signedIn.mockReturnValue({ kind: "scope", ...who });
    await act(show);
    expect(peekText).not.toHaveBeenCalled();
    expect(journalRead).not.toHaveBeenCalled();
    expect(host.querySelector("details")).toBeNull();
  });

  it.each([3, 4, 5])("uses the verified opening for a v%i draft without passing it to the v1 reader", async (schemaVersion) => {
    const work = { schemaVersion, documentId: DOCUMENT };
    verified.mockResolvedValue(work);
    evidence.mockResolvedValue({ snapshot: { documentId: DOCUMENT, document: { ...later, schemaVersion } }, pending: [{}] });
    await act(show);
    expect(evidence).toHaveBeenCalledWith(DOCUMENT, work);
    expect(journalRead).not.toHaveBeenCalled();
    expect(host.querySelector("details")?.textContent).toContain("Neslani lokalni nacrt.");
  });

  it("leaves out the snapshot that is already submitted", async () => {
    journalRead.mockResolvedValue({ snapshot: { documentId: DOCUMENT, document: first }, pending: [{}] });
    await act(show);
    expect(host.querySelector("details")).toBeNull();
  });

  it("recovers an unsent copy after the submitted snapshot has replaced the local candidate", async () => {
    journalRead.mockResolvedValue({ snapshot: { documentId: DOCUMENT, document: first }, pending: [] });
    peekText.mockResolvedValue({ held: false, undelivered: null });
    peekCopies.mockResolvedValue(true);
    readSalvage.mockResolvedValue([{ document: first, unreceived: later }]);
    await act(show);
    expect(readSalvage).toHaveBeenCalledWith(DOCUMENT, undefined, true);
    expect(host.querySelector("details")?.textContent).toContain("Neslani lokalni nacrt.");
  });
});
