"use client";

import type { ReactNode } from "react";

import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { LookPage } from "../look/Look";
import { StudentDenied } from "../read/denied";
import sheet from "../sheet/sheet.module.css";

import { peerReviewText as t } from "./messages.hr";
import type { Read } from "./read";

/** The page of a peer review: the title, the way back and what `children` put side by side. */
export function PeerFrame({ title, lede, back, children }: { title: string; lede: string; back: { href: string; label: string }; children?: ReactNode }) {
  return <LookPage title={title} sub={lede} back={{ ...back, inBar: true }}><div className={`${sheet.stack} ${sheet.full}`}>{children}</div></LookPage>;
}

/** The marks every peer-review screen carries: the work is anonymous and the review does not enter the grade. */
export function Marks({ anonymous = true }: { anonymous?: boolean }) {
  return (
    <p role="note" className={sheet.fine} data-testid="peer-review-marks">
      {anonymous && <><strong>{t.anonymousWork}.</strong> {t.anonymousWorkNote}{" "}</>}
      <strong>{t.notGraded}.</strong>
    </p>
  );
}

/**
 * The three states of a read that are not an answer: still loading, gone and unavailable. A refusal is never
 * shown as "nothing to show". Returns null when the read is an answer (the caller draws it).
 */
export function notAnswer<T>(read: Read<T> | null, retry: () => void): ReactNode | null {
  if (read === null || read.kind === "signedOut") return <ListSkeleton label={t.loading} />;
  if (read.kind === "notFound") return <LoadAlert body={t.gone} />;
  if (read.kind === "unavailable") return <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: retry }} />;
  return null;
}

/** 403: the heading and the way back to the student's own space, instead of the page (V19, A3). */
export function Denied() {
  const { base } = useHost();
  return <StudentDenied base={base} />;
}

/** A text of a student as paragraphs, one per line; always text, never markup. */
export function Lines({ text }: { text: string }) {
  return <>{text.split("\n").filter((line) => line.trim() !== "").map((line, i) => <p key={i}>{line}</p>)}</>;
}
