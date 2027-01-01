"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import { Button, Dialog } from "@ductura/ui";

import { CodeEntry } from "./CodeEntry";
import { secondFactorPort, type SecondFactorPort } from "./second-factor";
import { useSecondFactorWords } from "./words";

/**
 * IDE-2FA-WEB-LOGIKA: the extra confirmation before a sensitive action. `confirm()` opens a dialog that
 * asks for a fresh code (from the app or a recovery code) and resolves true only after the server has
 * confirmed it (204); "Odustani" or Escape resolve false and the action does not run. The caller renders
 * `dialog` once next to the action:
 *
 *   const stepUp = useStepUp();
 *   const run = async () => { if (await stepUp.confirm()) await action(); };
 *   return <>{stepUp.dialog}<Button onClick={run}>…</Button></>;
 */
export function useStepUp(port?: Pick<SecondFactorPort, "verify" | "recover">): { confirm: () => Promise<boolean>; dialog: ReactNode } {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const pending = useRef<((confirmed: boolean) => void) | null>(null);
  const [open, setOpen] = useState(false);
  const t = useSecondFactorWords()?.auth;

  const settle = useCallback((confirmed: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setOpen(false);
    resolve?.(confirmed);
  }, []);

  const confirm = useCallback(() => {
    // A second ask while one is open answers the first as not confirmed: one dialog, one answer.
    pending.current?.(false);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      setOpen(true);
    });
  }, []);

  const dialog = t !== undefined && (
    <Dialog open={open} title={t.stepUp.title} onClose={() => settle(false)}
      actions={<Button type="button" tone="secondary" onClick={() => settle(false)}>{t.stepUp.cancel}</Button>}>
      <p>{t.stepUp.lead}</p>
      {open && <CodeEntry port={own} onConfirmed={() => settle(true)} />}
    </Dialog>
  );
  return { confirm, dialog };
}
