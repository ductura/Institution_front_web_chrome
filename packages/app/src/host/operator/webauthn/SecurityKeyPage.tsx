"use client";

import { Button, Card, PageFrame } from "@ductura/ui";
import pageStyles from "../operator-page.module.css";
import { useState } from "react";

import { secondFactorPort } from "../../auth/second-factor";
import { useStepUp } from "../../auth/StepUp";
import { useHost } from "../../context";
import { confirmWithKey, registerKey, type CeremonyResult } from "./read";
import { useSecurityKeyWords, type SecurityKeyWords } from "./words";

type Shown = { which: "register" | "confirm"; result: CeremonyResult } | null;

const text = (t: SecurityKeyWords, which: "register" | "confirm", result: CeremonyResult): string => {
  if (result.kind === "done") return which === "register" ? t.registered : t.confirmed;
  return { unsupported: t.unsupported, cancelled: t.cancelled, "no-key": t.noKey, already: t.already, "signed-out": t.signedOut, forbidden: which === "register" ? t.registerForbidden : t.confirmForbidden, refused: t.refused, rejected: t.rejected, replay: t.replay, unavailable: t.unavailable, unconfirmed: which === "register" ? t.registerUnconfirmed : t.confirmUnconfirmed }[result.kind];
};

/**
 * srv#2327: an account with an active second factor adds a key only after a recent confirmation, and the
 * server says so with a plain 403 forbidden. Then the code is asked for (useStepUp) and the same addition
 * runs once more. With a key already on the account, without an active code, or if the state cannot be read,
 * the refusal stands: its message sends the person to confirm with the key.
 */
async function codeCanHelp(): Promise<boolean> {
  const read = await secondFactorPort().read();
  return read.kind === "ready" && read.state.totp === "active" && !read.state.locked && !read.state.webauthn;
}

/** F4-PM2-R16: add and use a security key. The result is shown only after the server's answer; one ceremony at a time. */
export default function SecurityKeyPage() {
  const { role } = useHost();
  const t = useSecurityKeyWords();
  const stepUp = useStepUp();
  const [busy, setBusy] = useState<"register" | "confirm" | null>(null);
  const [again, setAgain] = useState(false);
  const [shown, setShown] = useState<Shown>(null);

  async function register(accountName: string): Promise<CeremonyResult> {
    const first = await registerKey(undefined, accountName);
    if (first.kind !== "forbidden" || !(await codeCanHelp())) return first;
    if (!(await stepUp.confirm())) return { kind: "cancelled" };
    setAgain(true);
    return registerKey(undefined, accountName);
  }

  if (t === null) return null;

  async function run(which: "register" | "confirm", accountName: string) {
    setBusy(which);
    setShown(null);
    const result = await (which === "register" ? register(accountName) : confirmWithKey());
    setBusy(null);
    setAgain(false);
    setShown({ which, result });
  }

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="webauthn">
      <PageFrame title={t.title} lede={t.lead}>
        {busy !== null && <p role="status">{again ? t.again : t.working}</p>}
        {shown !== null && <p role={shown.result.kind === "done" ? "status" : "alert"}>{text(t, shown.which, shown.result)}</p>}
        <Card title={t.registerTitle} level={2}>
          <p>{t.registerBody}</p>
          <Button busy={busy !== null} onClick={() => void run("register", t.accountName)}>{t.register}</Button>
        </Card>
        <Card title={t.confirmTitle} level={2}>
          <p>{t.confirmBody}</p>
          <Button tone="secondary" busy={busy !== null} onClick={() => void run("confirm", t.accountName)}>{t.confirm}</Button>
        </Card>
      </PageFrame>
      {stepUp.dialog}
    </section>
  );
}
