"use client";

import { useContext, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { Button, Dialog } from "@ductura/ui";

import { browserSignOutDeps, followLogoutNatively, signOutHere } from "../../../../src/client/logout-request";
import { currentSession, endAfterLogout } from "../../../../src/client/session-marks";
import { shellSession } from "./shell-session";

import { useLocale } from "../i18n";
import { EditorSignOutOutlet, SignOutSlot } from "./editor/save-status/SignOutSlot";
import styles from "./SignOut.module.css";

/**
 * "Odjava" with its dialog (A-6, E-0 R-3): the button opens it, the person
 * confirms, auth.logout.post ends the Ductura session, and the browser then
 * follows the route natively on to the AAI@EduHr logout and back to "/"
 * (INT-20c: a script request cannot follow that redirect, so the provider session
 * would outlive the sign-out). Without the server's confirmation nothing has
 * ended: the dialog says so and offers it again (F-285). Esc, the backdrop and
 * "Ostani" close it; while the request runs nothing closes it.
 */
export function SignOutDialogButton({ className, label, art }: { className?: string; label?: string; art?: ReactNode }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {art}
        {art ? <span>{label ?? t.shell.signOut}</span> : label ?? t.shell.signOut}
      </button>
      <SignOutDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * The rail's mark (Daniel 3. 12.): it asks to sign out, and the sign-out ends on the public home "/".
 * On the editor's pages the editor's own "Odjava" asks instead, so text kept only on this device is not lost.
 */
export function SignOutHome({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const slot = useContext(SignOutSlot);
  const [open, setOpen] = useState(false);
  const ask = () => {
    const editor = slot?.target?.querySelector("button");
    if (editor) editor.click();
    else setOpen(true);
  };
  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={ask}>{children}</button>
      <SignOutDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { work, app } = useLocale();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [all, setAll] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);

  const close = () => {
    if (busy) return;
    onClose();
    setFailed(false);
  };
  const confirm = async (everywhere: boolean) => {
    setAll(everywhere);
    setBusy(true);
    setFailed(false);
    // Daniel 3. 12.: signOutHere also clears the pins this browser keeps, on every sign-out path.
    const deps = browserSignOutDeps(everywhere);
    const session = shellSession();
    // The browser's record may still name an earlier session; the cookie holds one, so that one ends too.
    const recorded = currentSession(deps.store)?.tag ?? null;
    if (await signOutHere(session, deps)) {
      if (session !== null && recorded !== session.tag) endAfterLogout(deps.store, recorded, deps.jar);
      // Commit the confirmed state before native navigation can pause React's rendering.
      flushSync(() => setConfirmed(true));
      // The provider logout is followed through the plain logout route in both
      // cases: it works without the cookie the route above just cleared.
      followLogoutNatively();
      return;
    }
    setBusy(false);
    setFailed(true);
  };
  return (
    <Dialog
      open={open}
      title={confirmed ? app.host.signOutConfirmedTitle : work.auth.logoutTitle}
      onClose={close}
      dismissible={!busy}
      hideClose={confirmed}
      initialFocus={stay}
      error={failed ? app.host.signOutFailed : undefined}
      actions={
        confirmed ? undefined : <>
          <Button ref={stay} tone="quiet" onClick={close} disabled={busy}>{work.auth.logoutStay}</Button>
          <Button tone="quiet" busy={busy && all} onClick={() => void confirm(true)} disabled={busy}>{busy && all ? work.auth.loggingOut : app.host.signOutAll}</Button>
          <Button tone="secondary" busy={busy && !all} onClick={() => void confirm(false)} disabled={busy}>{busy && !all ? work.auth.loggingOut : work.auth.logoutConfirm}</Button>
        </>
      }
    >
      <p role={confirmed ? "status" : undefined}>{confirmed ? app.host.signOutProviderPending : work.signInState.logoutBody}</p>
    </Dialog>
  );
}

/**
 * "Odjava" with its dialog, in the shell's account place: the last row of the account menu
 * (with its class and icon), else an outlined button.
 */
export default function SignOut({ className, art }: { className?: string; art?: ReactNode }) {
  return (
    <EditorSignOutOutlet>
      <SignOutDialogButton className={className ?? styles.signOut} art={art ?? undefined} />
    </EditorSignOutOutlet>
  );
}
