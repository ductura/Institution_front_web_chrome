"use client";

import { Button, Card, Checkbox, Steps, Tag } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { countHr } from "../../lib/i18n/hr";
import { messagesHr } from "../../lib/i18n/messages.hr";
import { gapCount } from "../summary/steps-not-received";
import { readJournalScope } from "../editor/EditorPage.scope";
import { confirmationKey, samePath, stepHref } from "./flow";

const t = messagesHr.declaration;
const s = messagesHr.summary;

/**
 * TODO(ugovor): the part of the process summary (ProcessSummaryV1, SRV-23)
 * this step shows. The student's read of the summary is not in the published
 * contract yet; on its release the page reads it through src/client and this
 * type gives way to the contract's.
 */
export type RecordedSummary = {
  readonly sessions: { readonly breakAboveMinutes: number; readonly count: number };
  readonly pastes: {
    readonly listedAboveCharacters: number;
    readonly listed: readonly unknown[];
    readonly smallerCount: number;
  };
  readonly gaps: { readonly items: readonly unknown[] };
  readonly recordState: "complete" | "has_gaps";
};

/** The variants of the "Zabilježeno u Ducturi" block: puno and prazno come from `ready`. */
export type RecordedRead =
  | { readonly kind: "ready"; readonly summary: RecordedSummary }
  | { readonly kind: "loading" }
  | { readonly kind: "error" };

function isEmpty(summary: RecordedSummary): boolean {
  return summary.sessions.count === 0 && summary.pastes.listed.length === 0
    && summary.pastes.smallerCount === 0 && gapCount(summary) === 0;
}

/** Each number with the threshold that decides it (PRODUCT §5 rule 12); nothing summed. */
export function recordedRows(summary: RecordedSummary): readonly string[] {
  const minutes = s.units.minutesGenitive;
  const chars = s.units.charactersGenitive;
  const { sessions, pastes, gaps } = summary;
  return [
    `${s.sessions.count}: ${sessions.count} (${s.sessions.threshold} ${countHr(sessions.breakAboveMinutes, minutes.one, minutes.few, minutes.many)})`,
    `${t.pastesListed}: ${pastes.listed.length} (${s.pastes.listedThreshold} ${countHr(pastes.listedAboveCharacters, chars.one, chars.few, chars.many)})`,
    `${s.pastes.smaller}: ${pastes.smallerCount}`,
    `${s.gaps.heading}: ${gapCount(summary)}`,
    `${s.recordState.label}: ${summary.recordState === "complete" ? s.recordState.complete : t.hasGaps}`,
  ];
}

export type DeclarationViewProps = {
  readonly recorded: RecordedRead;
  readonly confirmed: boolean;
  readonly onConfirm: (confirmed: boolean) => void;
  readonly onNext: () => void;
  readonly onBack: () => void;
  readonly onRetry: () => void;
};

/**
 * S: E-9, step 2 of the submission (WEB-24, C-3). What Ductura recorded and
 * what the student declares stand in separate blocks (D-40, D-44). Only the
 * unticked "Potvrđujem izjavu" holds the flow; a block that cannot load does
 * not, as a technical error never stops a submission (§5 rule 11).
 */
export function DeclarationView({ recorded, confirmed, onConfirm, onNext, onBack, onRetry }: DeclarationViewProps) {
  const hint = useId();
  return (
    <div className="page declaration">
      <Steps currentStep={2} />
      <h1>{t.title}</h1>
      <Card
        title={t.recorded}
        busy={recorded.kind === "loading"}
        error={recorded.kind === "error" ? t.recordedError : undefined}
      >
        {recorded.kind === "ready" && (
          <>
            <Tag>{t.recordedTag}</Tag>
            {isEmpty(recorded.summary) ? (
              <p>{t.recordedEmpty}</p>
            ) : (
              <ul>{recordedRows(recorded.summary).map((row) => <li key={row}>{row}</li>)}</ul>
            )}
            <p>{t.recordedNote}</p>
          </>
        )}
      </Card>
      {recorded.kind === "loading" && <p role="status">{t.recordedLoading}</p>}
      {recorded.kind === "error" && <Button tone="quiet" onClick={onRetry}>{t.retry}</Button>}
      <Card title={t.declared}>
        <Tag>{t.declaredTag}</Tag>
        <p>{recorded.kind === "ready" ? t.statement : t.statementWithoutRecord}</p>
        <Checkbox label={t.confirm} hint={t.keptHere} checked={confirmed}
          onChange={(event) => onConfirm(event.currentTarget.checked)} />
      </Card>
      <p>
        <Button disabled={!confirmed} aria-describedby={confirmed ? undefined : hint} onClick={onNext}>{t.next}</Button>
        <Button tone="quiet" onClick={onBack}>{t.back}</Button>
      </p>
      {!confirmed && <p id={hint}>{t.nextHint}</p>}
    </div>
  );
}

export type DeclarationProps = {
  readonly assignmentId: string;
  readonly recorded: RecordedRead;
  /** Where a path of the flow (written without a host's base) is opened; the host adds its base. */
  readonly hrefOf?: (path: string) => string;
};

export function readConfirmed(key: string | null): boolean {
  if (key === null) return false;
  try {
    return window.sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function writeConfirmed(key: string | null, confirmed: boolean): void {
  if (key === null) return;
  try {
    if (confirmed) window.sessionStorage.setItem(key, "1");
    else window.sessionStorage.removeItem(key);
  } catch {
    // Without storage the tick holds until the page is left.
  }
}

/** The current sign-in's session tag, shared by steps 2 and 3. */
export function useSessionTag(): string | null {
  const [tag, setTag] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void readJournalScope().then((read) => { if (live && read.kind === "scope") setTag(read.session.tag); });
    return () => { live = false; };
  }, []);
  return tag;
}

/** Keep the confirmation for this sign-in and hand it to step 3 even when storage is refused. */
export default function Declaration({ assignmentId, recorded, hrefOf = samePath }: DeclarationProps) {
  const router = useRouter();
  const tag = useSessionTag();
  const key = tag === null ? null : confirmationKey(tag, assignmentId);
  const [confirmed, setConfirmed] = useState(false);
  // Read after the first render, so the server's markup (unticked) matches.
  useEffect(() => setConfirmed(readConfirmed(key)), [key]);
  return (
    <DeclarationView
      recorded={recorded}
      confirmed={confirmed}
      onConfirm={(next) => {
        setConfirmed(next);
        writeConfirmed(key, next);
      }}
      onNext={() => router.push(hrefOf(stepHref(assignmentId, "pregled", confirmed ? tag ?? undefined : undefined)))}
      onBack={() => router.push(hrefOf(stepHref(assignmentId, "tekst")))}
      onRetry={() => router.refresh()}
    />
  );
}
