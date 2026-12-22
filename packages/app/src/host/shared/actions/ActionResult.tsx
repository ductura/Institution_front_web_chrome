"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { Button, Dialog, Notice } from "@ductura/ui";

import { useLocale } from "../../../i18n";
import type { ActionList, ShownOutcome } from "./action-list";
import type { ActionsText } from "./messages.hr";
import { refusalText, type AnyAnswer, type Refusal, type WriteOutcome } from "./write-outcome";

function outcomeText(outcome: ShownOutcome, t: ActionsText): string {
  if (outcome.kind === "refused") return outcome.texts.refused?.(outcome) ?? refusalText(outcome, t.refused);
  return outcome.kind === "done" ? outcome.texts.done ?? t.done : t[outcome.kind];
}

/**
 * The outcome of the last action and a failed refresh. Put it beside the list, never inside its "loaded" branch.
 * `hold` while a dialog is open: the page behind it is inert, and closing gives the focus back to the opener, so the
 * message comes, and takes the focus, once the dialog is gone.
 */
export function ActionResult({ actions, hold = false }: { actions: Pick<ActionList<unknown>, "list" | "outcome" | "refreshing" | "check">; hold?: boolean }) {
  const t = useLocale().app.actions;
  const { list, outcome, refreshing, check } = actions;
  const ref = useRef<HTMLDivElement>(null);
  const focused = useRef(0);
  const id = outcome?.id ?? 0;
  useEffect(() => {
    if (hold || id === 0 || focused.current === id) return;
    focused.current = id;
    ref.current?.focus();
  }, [id, hold]);
  if (hold) return null;
  const unconfirmed = outcome?.kind === "unconfirmed";
  const stale = list.kind === "ok" && list.stale;
  return (
    <>
      {outcome ? (
        <div ref={ref} tabIndex={-1}>
          <Notice tone={unconfirmed || outcome.kind === "refused" ? "warn" : "info"}>{outcomeText(outcome, t)}</Notice>
        </div>
      ) : null}
      {stale ? <Notice tone="warn">{t.stale}</Notice> : null}
      {unconfirmed || stale ? (
        <Button tone="secondary" busy={refreshing} onClick={() => void check()}>
          {unconfirmed ? (refreshing ? t.checking : t.check) : refreshing ? t.reloading : t.reload}
        </Button>
      ) : null}
    </>
  );
}

export type ConfirmActionProps = {
  actions: Pick<ActionList<unknown>, "busy" | "clear">;
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  tone?: "primary" | "danger";
  /** Calls `actions.act(...)` and returns what it returned. */
  onConfirm: () => Promise<WriteOutcome<AnyAnswer> | null>;
  /** The page's own words for a refusal, as in `act`. */
  refused?: (refusal: Refusal) => string | undefined;
  onClose: () => void;
};

/**
 * A confirmation over the shared Dialog. A refusal stays in it, with the input; a done or unconfirmed write closes it,
 * so the message beside the list (`<ActionResult hold={open}>`) and the list itself can be seen.
 */
export function ConfirmAction({ actions, open, title, children, confirmLabel, tone = "primary", onConfirm, refused, onClose }: ConfirmActionProps) {
  const t = useLocale().app.actions;
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const cancel = () => {
    if (refusal) actions.clear();
    setRefusal(null);
    onClose();
  };
  const confirm = async () => {
    setRefusal(null);
    const outcome = await onConfirm();
    if (outcome?.kind === "refused") setRefusal(outcome);
    else if (outcome) onClose();
  };
  return (
    <Dialog open={open} title={title} onClose={cancel} dismissible={!actions.busy}
      error={refusal ? refused?.(refusal) ?? refusalText(refusal, t.refused) : undefined}
      actions={<>
        <Button tone="secondary" busy={actions.busy} onClick={cancel}>{t.cancel}</Button>
        <Button tone={tone} busy={actions.busy} onClick={() => void confirm()}>{confirmLabel}</Button>
      </>}>
      {children}
    </Dialog>
  );
}
