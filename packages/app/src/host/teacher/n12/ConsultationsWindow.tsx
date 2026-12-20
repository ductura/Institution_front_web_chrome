"use client";

import { useState, type MouseEvent, type ReactNode } from "react";

import { N12Consultations } from "./N12Consultations";

const SUFFIX = "/konzultacije";

/**
 * ED-OGL-18-ZAPISNICI: the "Konzultacije" link in the teacher's comments opens the records as an ogledni-style
 * window over the work (Daniel 18. 12.: everything extra opens as a window). The link keeps its href, so a new
 * tab, a modifier click or no script still reach the page route, which stays the fallback.
 */
export function ConsultationsLink({ href, documentId, children }: {
  href: string; documentId: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const workHref = href.endsWith(SUFFIX) ? href.slice(0, -SUFFIX.length) : href;
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setOpen(true);
  };
  return (
    <>
      <a href={href} onClick={onClick} aria-haspopup="dialog">{children}</a>
      {open && (
        <N12Consultations documentId={documentId} workHref={workHref} appPath={href}
          inDialog={{ onClose: () => setOpen(false) }} />
      )}
    </>
  );
}
