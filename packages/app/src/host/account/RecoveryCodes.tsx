"use client";

import { useEffect, useRef } from "react";

import { Button } from "@ductura/ui";

import pane from "../settings/pane/settings.module.css";
import { accountSecondFactorMessages as t } from "./messages.hr";

/**
 * IDE-2FA-WEB-LOGIKA: the ten recovery codes, shown once (after enrolment or after new ones are made).
 * They live only in this component's props: closing it with "nastavi" drops them, nothing keeps them.
 * The heading takes the focus, so a screen reader starts at the codes.
 */
export function RecoveryCodes({ codes, onDone }: { codes: readonly string[]; onDone: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section aria-labelledby="rezervni-kodovi">
      <h2 id="rezervni-kodovi" ref={heading} tabIndex={-1}>{t.codes.heading}</h2>
      <p>{t.codes.lead}</p>
      <ol className={pane.codes} aria-label={t.codes.listLabel} translate="no">
        {codes.map((code) => <li key={code}><code>{code}</code></li>)}
      </ol>
      <div className="acts"><Button type="button" onClick={onDone}>{t.codes.done}</Button></div>
    </section>
  );
}
