"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@ductura/ui";

import { install, installOffer, onInstallOffer } from "./install-prompt";
import { installText } from "./messages.hr";

/** IDE-T5: shown only while the browser offers installation. */
export function InstallApp() {
  const offer = useSyncExternalStore(onInstallOffer, installOffer, () => null);
  if (!offer) return null;
  return (
    <section>
      <h3>{installText.title}</h3>
      <p>{installText.note}</p>
      <Button tone="quiet" onClick={install}>{installText.button}</Button>
    </section>
  );
}
