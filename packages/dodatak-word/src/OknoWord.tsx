"use client";

// PROC-DODATAK-WORD: the pane with the real Office.js (loaded by the page from Microsoft's address) and the
// generated client of Ductura's own origin. Mounted by packages/app/app/dodatak-word/page.tsx.
import { Okno } from "./Okno";
import { startOffice, type LinkedDocument } from "./office";
import { deviceStorage } from "./pohrana";
import { Pane } from "./stroj";
import { linkCall, pairingCall } from "./veza-api";

function connect(document: LinkedDocument): Pane {
  return new Pane({ document, storage: deviceStorage(), pairingCall, linkCall });
}

export function OknoWord() {
  return <Okno start={() => startOffice()} connect={connect} />;
}
