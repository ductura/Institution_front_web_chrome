"use client";

import { LegalHolds, PageFrame, PanelTabs, RetentionClasses, type LegalHoldSubjectType, type LegalHoldsState, type RetentionClassesState } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { fetchLegalHolds, placeLegalHold, releaseLegalHold, type FailedKind, type LegalHoldActionOutcome, type LegalHoldRow } from "@/client/legal-holds";
import { fetchRetention, type RetentionClassRow } from "@/client/retention";

import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { actionsHr } from "../../shared/actions/messages.hr";
import { retentionMessages as t } from "./messages.hr";
import { WithheldItems, type HoldChoice } from "./WithheldItems";

/** The catalogue text for an answer: the page never shows a raw server code. */
const say = (kind: FailedKind | "invalid" | "stale" | "missingSubject"): string =>
  ({
    signedOut: t.errors.unauthorized, denied: t.errors.forbidden, unavailable: t.errors.unavailable,
    invalid: t.errors.invalid, stale: t.errors.stale, missingSubject: t.errors.missingSubject,
  })[kind];

const classLabels = t.classes;
const holdLabels = t.holds;

/** A class as the table shows it: named from the catalogue by its key, never by the server's message key. */
const shown = (c: RetentionClassRow) => ({ classId: c.key, name: t.classNames[c.key], retentionDays: c.retentionDays, mode: c.mode });

const subjectOf = (h: LegalHoldRow): string => `${holdLabels.subjectTypes[h.subjectType]}: ${h.subjectId}`;
const choice = (released: boolean) => (h: LegalHoldRow): HoldChoice => ({ id: h.id, caseReference: h.caseReference, subject: subjectOf(h), released });

function useClasses() {
  const [state, setState] = useState<RetentionClassesState>({ kind: "loading" });
  const load = useCallback(() => {
    setState({ kind: "loading" });
    void fetchRetention().then((out) => setState(out.kind === "ok" ? { kind: "ready", classes: out.classes.map(shown) } : { kind: "error", message: say(out.kind) }));
  }, []);
  useEffect(load, [load]);
  return [state, load] as const;
}

function useHolds() {
  const region = useRegion("hr");
  const [raw, setState] = useState<LegalHoldsState>({ kind: "loading" });
  // The holds whose withheld items can be read, the released ones last; null until the list was read.
  const [choices, setChoices] = useState<readonly HoldChoice[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | undefined>();
  const [note, setNote] = useState("");

  const read = useCallback(async () => {
    const out = await fetchLegalHolds();
    // A failed read keeps the last choices, and with them a started entry; signed out or refused, nothing stays.
    if (out.kind !== "unavailable") setChoices(out.kind === "ok" ? [...out.holds.map(choice(false)), ...out.released.map(choice(true))] : null);
    setState(out.kind === "ok"
      ? {
          kind: "ready",
          // The read names neither the placer nor whether the hold is the reader's own (LOK-SRV-2):
          // the row shows only the time, and a refused release of an own hold answers 403.
          holds: out.holds.map((h) => ({
            id: h.id, subject: subjectOf(h),
            caseReference: h.caseReference, placedAt: h.placedAt, own: false,
          })),
        }
      : { kind: "error", message: say(out.kind) });
  }, []);
  const load = useCallback(() => {
    setState({ kind: "loading" });
    void read();
  }, [read]);
  useEffect(load, [load]);

  const act = async (call: () => Promise<LegalHoldActionOutcome>, done: string, unconfirmed: string, denied: string = t.errors.forbidden) => {
    setBusy(true);
    setActionError(undefined);
    setNote("");
    const out = await call();
    if (out.kind === "ok") setNote(done);
    else setActionError(out.kind === "denied" ? denied : out.kind === "unknown" ? (out.why === undefined ? unconfirmed : actionsHr.afterUnknown[out.why]) : say(out.kind));
    // A stale answer means the list is out of date; an ok answer changed it, an unknown one may have. Read it again either way.
    if (out.kind === "ok" || out.kind === "stale" || out.kind === "unknown") await read();
    setBusy(false);
    // For LegalHolds.onPlace: whether the entry was saved. The form keeps the entry until it hears true.
    return out.kind === "ok";
  };
  // The read keeps the instant; it is written in the person's region only here, so a change of region shows at once.
  const state = useMemo<LegalHoldsState>(
    () => (raw.kind === "ready" ? { ...raw, holds: raw.holds.map((h) => ({ ...h, placedAt: region.dateTime(h.placedAt) })) } : raw),
    [raw, region],
  );
  return {
    state, choices, busy, actionError, note, load, read,
    place: (input: { subjectType: LegalHoldSubjectType; subjectId: string; caseReference: string }) => act(() => placeLegalHold(input), holdLabels.placed, t.errors.placeUnconfirmed),
    release: (id: string, reason: string) => void act(() => releaseLegalHold(id, reason), holdLabels.released, t.errors.releaseUnconfirmed, t.errors.releaseForbidden),
  };
}

/**
 * A-05 /ustanova/cuvanje (M10.7): two cards for the institution administrator, the data classes
 * with their period and mode (read only) and the legal holds (place, release with a reason).
 * Reads and writes go only through src/client; the server decides who may do what (403 is shown
 * as the catalogue text).
 */
export default function DataRetentionPage() {
  const { page, role } = useHost();
  const [classes, reloadClasses] = useClasses();
  const holds = useHolds();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label}>
        <PanelTabs
          label={t.tabsLabel}
          tabs={[
            { id: "classes", label: t.tabClasses, content: <RetentionClasses labels={classLabels} state={classes} onRetry={reloadClasses} /> },
            {
              id: "holds",
              label: t.tabHolds,
              content: (
                <>
                  <p role="status">{holds.note}</p>
                  <LegalHolds labels={holdLabels} state={holds.state} busy={holds.busy} actionError={holds.actionError}
                    onPlace={holds.place} onRelease={holds.release} onRetry={holds.load} />
                  {holds.choices === null ? null : <WithheldItems holds={holds.choices} onHoldChanged={holds.read} />}
                </>
              ),
            },
          ]}
        />
      </PageFrame>
    </section>
  );
}
