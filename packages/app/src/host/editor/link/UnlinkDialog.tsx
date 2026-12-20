"use client";

// ED-OGL-12: the sample's "Ukloni poveznicu" list (tools.js removeLink): one entry per link with its text and "Zadrži tekst",
// or "Nema običnih poveznica u radu." when there is none.
import { Dialog } from "@ductura/ui";

import { Entry } from "../shell/sample-parts";
import oglStyles from "../shell/ogl-dialog.module.css";
import type { LinkSpan } from "./link-commands";
import { linkHr } from "./messages.hr";

export function UnlinkDialog({ links, onPick, onClose }: { links: readonly LinkSpan[]; onPick: (span: LinkSpan) => void; onClose: () => void }) {
  return (
    <Dialog open sheet title={linkHr.unlinkTitle} onClose={onClose}>
      {links.length === 0 ? <p className={oglStyles.empty}>{linkHr.none}</p>
        : links.map((span) => <Entry key={span.from} icon="Unlink2" title={span.text} small={linkHr.keepText} data-unlink={span.from} onClick={() => onPick(span)} />)}
    </Dialog>
  );
}
