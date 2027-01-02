"use client";

/**
 * Step 4 of the submission (WEB-26, S: E-10, PD-3), through the v1 client only.
 * evidence.open.post gives the work; the page shows exactly the text of its
 * revision on the server and submission.submit.post sends that revision and
 * nothing else. One request at a time: a second click while one is on its
 * way sends nothing. Success is the signed receipt (WEB-22, B-6), and only
 * then the page moves to step 5.
 *
 * TODO(ugovor): student.submission.get comes with @ductura/contracts 3.1.0
 * (SRV-19, SRV-25); until then the page passes no transport (`local`) and
 * "Provjeri stanje predaje" reads as unknown.
 * TODO(DAN-699): the device check (text on this device the server lacks)
 * returns with the editor journal of the workspace (WEB-14 part 2).
 * TODO(editor-core): `openWork` and the snapshot check of editor-core are not
 * in the pages' type graph yet, so the open is read here through createApi:
 * the body is the contract's exact shape, and the text is shown only when its
 * bytes hash to the `documentHash` the server named.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { createApi, errorBody, goToSignIn, type ApiOptions } from "@/client/api";
import { cellCitationsOf } from "@/domain/document/schema";
import { useOnline } from "@/client/online-status";
import { readSubmissionState, submitWork, type LocalCall, type SubmitInput, type SubmitOutcome } from "@/client/submission";

import { readConfirmed, useSessionTag } from "../predaja/Declaration";
import { confirmationKey, samePath } from "../predaja/flow";
import type { Stage } from "../predaja/stage";
import { SubmitDialog } from "../predaja/SubmitDialog";
import { nextOf, OUTCOME_ID, SubmissionView, type Answer, type Next, type TextNode, type WorkRead } from "./SubmissionView";

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Blocks with words, by the block the page shows them as; the same ones the server counts (documentWordCount). */
const TEXT_BLOCKS: ReadonlyMap<unknown, TextNode["type"]> = new Map([
  ["paragraph", "paragraph"], ["heading", "heading"], ["bulletItem", "bulletItem"], ["orderedItem", "paragraph"], ["quote", "quote"],
]);
/** Blocks of document v4 and v5 whose words the server does not count. */
const OTHER_BLOCKS: ReadonlySet<unknown> = new Set(["codeBlock", "table", "image", "formula", "pageBreak", "horizontalRule", "music"]);
/** Inline nodes without a text of their own: a source cited as a node, and the others of document v3 to v5. */
const ATOMS: ReadonlySet<unknown> = new Set(["citation", "footnote", "crossReference", "inlineFormula", "field"]);
/** An atom adds no word but separates the text on its two sides, as in documentWordCount. */
const ATOM: TextNode["children"][number] = { text: " ", marks: [] };

/** One inline node as the page reads it, or null when it is none of the document's. */
function inlineOf(child: unknown): TextNode["children"][number] | null {
  if (!isObject(child)) return null;
  if (ATOMS.has(child.type)) return ATOM;
  if (typeof child.text !== "string" || !Array.isArray(child.marks)) return null;
  // A mark is its name, or from v4 an object with the name as its type (a link, a highlight).
  const marks = child.marks.map((mark: unknown) => (isObject(mark) ? mark.type : mark));
  return marks.every((mark) => typeof mark === "string") ? { ...child, text: child.text, marks } : null;
}

/** The blocks with words one node holds (a box holds paragraphs), or null when it is no node of a document. */
function blocksOf(node: unknown): TextNode[] | null {
  if (!isObject(node)) return null;
  if (OTHER_BLOCKS.has(node.type)) return typeof node.id === "string" ? [] : null;
  if (!Array.isArray(node.children)) return null;
  if (node.type === "box") return allOf(node.children, blocksOf)?.flat() ?? null;
  const type = TEXT_BLOCKS.get(node.type);
  const children = allOf(node.children, inlineOf);
  return type === undefined || children === null ? null : [{ ...node, type, children }];
}

/** Every item read, or null when one of them is not readable: a part of the text is never left out unsaid. */
function allOf<T>(items: readonly unknown[], read: (item: unknown) => T | null): T[] | null {
  const out: T[] = [];
  for (const item of items) {
    const found = read(item);
    if (found === null) return null;
    out.push(found);
  }
  return out;
}

/** The blocks with words of a document, or null when it is not one. */
export function blocksIn(document: unknown): TextNode[] | null {
  const nodes = isObject(document) ? document.nodes : undefined;
  return Array.isArray(nodes) ? allOf(nodes, blocksOf)?.flat() ?? null : null;
}

/** How many different sources the text cites and the document holds: the entries of its derived list of literature. */
export function citedIn(document: unknown): number {
  if (!isObject(document) || !Array.isArray(document.sources)) return 0;
  const known = new Set(document.sources.map((source: unknown) => (isObject(source) ? source.id : undefined)));
  const cited = new Set<unknown>();
  const visit = (node: unknown): void => {
    if (!isObject(node)) return;
    if (node.type === "citation" && typeof node.sourceId === "string" && known.has(node.sourceId)) cited.add(node.sourceId);
    if (node.type === "table") cellCitationsOf(node).forEach(visit);
    // Boxes and tables hold their text under names of their own.
    for (const part of Object.values(node)) if (Array.isArray(part)) part.forEach((item) => (Array.isArray(item) ? item.forEach(visit) : visit(item)));
  };
  if (Array.isArray(document.nodes)) document.nodes.forEach(visit);
  return cited.size;
}

/** The document of a snapshot, or null when its bytes do not hash to `documentHash` or are not JSON. */
async function documentOf(document: string, documentHash: string): Promise<unknown> {
  try {
    const bytes = Uint8Array.from(atob(document), (char) => char.charCodeAt(0));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if ([...digest].map((b) => b.toString(16).padStart(2, "0")).join("") !== documentHash) return null;
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

/** The blocks with words of a snapshot, or null when its bytes do not hash to `documentHash` or it is not a document. */
export async function textOf(document: string, documentHash: string): Promise<TextNode[] | null> {
  return blocksIn(await documentOf(document, documentHash));
}

/** The work to submit (evidence.open.post); a refusal that names a place is that place. */
export async function readWork(assignmentId: string, api: ApiOptions = {}): Promise<WorkRead | { kind: "notice" } | { kind: "signIn" }> {
  try {
    const result = await createApi({ ...api, protocol: "1" })("evidence.open.post", {
      params: undefined, query: undefined, body: { assignmentId },
    });
    if (!result.ok) {
      const status = (errorBody(result) as { status?: unknown } | undefined)?.status;
      if (result.status === 401) return { kind: "signIn" };
      if (status === "not_accepting") return { kind: "notice" };
      return status === "not_started" ? { kind: "empty" } : { kind: "unavailable" };
    }
    const work = result.body;
    if (work.currentRevision === 0) return { kind: "empty" };
    const held = await documentOf(work.document, work.documentHash);
    const nodes = blocksIn(held);
    const cited = citedIn(held);
    // A text that does not hash to what the server named is never shown, so never sent.
    return nodes === null ? { kind: "unavailable" } : {
      kind: "ready", documentId: work.documentId, revision: work.currentRevision, nodes, ...(cited > 0 ? { cited } : {}),
      snapshot: { hash: work.documentHash, head: work.headSegmentHash, submitted: work.submitted },
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Runs `send` once at a time: a call while one is on its way gets null and sends nothing. */
export function oneAtATime<A, T>(send: (input: A) => Promise<T>): (input: A) => Promise<T | null> {
  let busy = false;
  return async (input) => {
    if (busy) return null;
    busy = true;
    try {
      return await send(input);
    } finally {
      busy = false;
    }
  };
}

/**
 * Follows an answer only while the page that asked is still shown. After Back
 * or any other way out, a late answer neither navigates nor draws anything.
 */
export function whileShown<A>(shown: { readonly current: boolean }, follow: (answer: A) => void): (answer: A | null) => void {
  return (answer) => {
    if (answer !== null && shown.current) follow(answer);
  };
}

export type SubmissionProps = {
  readonly assignmentId: string;
  readonly stage: Stage;
  /** TODO(ugovor): the transport of student.submission.get (SRV-22); none until 3.1.0. */
  readonly local?: LocalCall;
  /** Where a path of the flow (written without a host's base) is opened; the host adds its base. */
  readonly hrefOf?: (path: string) => string;
};

/** Another assignment starts from nothing: no text or answer of the one before stays. */
export default function Submission(props: SubmissionProps) {
  return <AssignmentSubmission key={props.assignmentId} {...props} />;
}

function AssignmentSubmission({ assignmentId, stage, local, hrefOf = samePath }: SubmissionProps) {
  const router = useRouter();
  const online = useOnline();
  const [work, setWork] = useState<WorkRead>({ kind: "loading" });
  const [confirmed, setConfirmed] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [next, setNext] = useState<Extract<Next, { go: null }> | null>(null);
  const base = `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;
  const here = `${base}/predaja/slanje`;
  const send = useRef(oneAtATime((input: SubmitInput) => submitWork(input, { local }))).current;
  // Only the last read started counts: an older answer arriving later never replaces a newer one.
  const ticket = useRef(0);
  // Set on every mount (StrictMode mounts twice), cleared when the page goes.
  const shown = useRef(false);

  const follow = useCallback((answer: Answer) => {
    const step = nextOf(answer);
    if (step.go === null) {
      setNext(step);
      // The answer takes the focus once it is drawn (#385 H8).
      requestAnimationFrame(() => document.getElementById(OUTCOME_ID)?.focus());
    } else if (step.go === "receipt") router.push(hrefOf(`${base}/predaja/potvrda`));
    else if (step.go === "notice") router.push(hrefOf(`/student/zadatak/${encodeURIComponent(assignmentId)}`));
    else goToSignIn(hrefOf(here));
  }, [assignmentId, base, here, hrefOf, router]);

  const load = useCallback(async () => {
    const mine = ++ticket.current;
    setWork({ kind: "loading" });
    setNext(null);
    const read = await readWork(assignmentId);
    if (mine !== ticket.current) return;
    if (read.kind !== "notice" && read.kind !== "signIn") setWork(read);
    else if (read.kind === "notice") router.push(hrefOf(`/student/zadatak/${encodeURIComponent(assignmentId)}`));
    else goToSignIn(hrefOf(here));
  }, [assignmentId, here, hrefOf, router]);

  // Read after the first render, so the server's markup (unconfirmed, loading) matches.
  // The confirmation counts only for the sign-in that made it (WEB-24, flow.ts).
  const tag = useSessionTag();
  useEffect(() => setConfirmed(tag !== null && readConfirmed(confirmationKey(tag, assignmentId))), [tag, assignmentId]);
  useEffect(() => {
    shown.current = true;
    return () => { shown.current = false; };
  }, []);
  useEffect(() => {
    void load();
    return () => { ticket.current += 1; };
  }, [load]);

  const submit = async () => {
    if (work.kind !== "ready" || !online) return;
    setSending(true);
    const outcome: SubmitOutcome | null = await send({ assignmentId, documentId: work.documentId, revision: work.revision });
    whileShown(shown, (answer: SubmitOutcome) => {
      setSending(false);
      setDialog(false);
      follow(answer);
    })(outcome);
  };

  const check = async () => {
    if (checking) return;
    setChecking(true);
    const state = local === undefined ? { kind: "nepoznato" as const } : await readSubmissionState(local, assignmentId);
    whileShown(shown, (answer: Answer) => {
      setChecking(false);
      follow(answer);
    })({ kind: "check", state });
  };

  return (
    <>
      <SubmissionView work={work} stage={stage} confirmed={confirmed} online={online} sending={sending} checking={checking}
        next={next} onOpen={() => setDialog(true)} onCheck={() => void check()} onReload={() => void load()}
        onDeclaration={() => router.push(hrefOf(`${base}/predaja/izjava`))} onBack={() => router.push(hrefOf(`${base}/predaja/pregled`))} />
      <SubmitDialog open={dialog} revision={work.kind === "ready" ? work.revision : 0} late={stage.kind === "closed"}
        sending={sending} onSubmit={() => void submit()} onClose={() => setDialog(false)} />
    </>
  );
}
