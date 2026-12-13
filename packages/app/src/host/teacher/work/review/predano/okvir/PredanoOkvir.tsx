"use client";

import { useMemo, type ReactNode } from "react";

import type { SessionMark } from "@/client/session-marks";
import { useLiveView } from "@/components/teacher/LiveText";
import { outlineOf } from "../../../../n06/outline-model";
import { textBlocksOfDocument } from "../../../../provenance/marked-text";
import { chaptersOf } from "./model";
import { okvirMessages as t } from "./messages.hr";
import OkvirShell, { type OtherView, type SentVersion, type Submission } from "./OkvirShell";
import type { OkvirSlots } from "./slots";

/**
 * The submitted work in its shell: reads the submitted text through the same live reader the work page uses (the
 * server sends the submitted bytes, never a later draft), cuts it into chapters and hands it to the shell.
 */
export default function PredanoOkvir({ documentId, session, version, submission, versions, slots, changes, onOtherView, liveHref }: {
  documentId: string; session: SessionMark | null; version: number | null; submission: Submission; versions?: readonly SentVersion[];
  slots?: OkvirSlots; changes?: ReactNode; onOtherView: (id: OtherView) => void; liveHref: string;
}) {
  const { view } = useLiveView(documentId, session);
  const chapters = useMemo(() => {
    if (view.document === null) return [];
    return chaptersOf(textBlocksOfDocument(view.document) ?? [], outlineOf(view.document), t.lead);
  }, [view.document]);
  const unavailable = view.connection === "signedOut" || view.connection === "notFound";
  const state = view.document !== null ? "ready" : view.empty ? "none" : unavailable ? "unavailable" : "loading";
  return <OkvirShell {...{ documentId, version, chapters, state, submission, versions, slots, changes, onOtherView, liveHref }} />;
}
