"use client";

import { useId } from "react";

import { Button } from "@ductura/ui";

import { useLocale } from "../../../i18n";
import { MAX_PINS } from "./pins";
import { usePins } from "./PinsContext";

/**
 * Daniel 3. 12.: pins a work or a course to the side bar, or unpins it. `href` is the route inside the
 * app (no base). Outside the signed-in host there are no pins, so there is no button.
 */
export function PinButton({ href, label, className }: { href: string; label: string; className?: string }) {
  const pins = usePins();
  const { t } = useLocale();
  const note = useId();
  if (pins === null) return null;
  const text = { ...t.shell.pin, full: t.shell.pin.full.replace("{n}", String(MAX_PINS)) };
  const pinned = pins.isPinned(href);
  const blocked = !pinned && pins.full;
  return (
    <>
      <Button
        tone="secondary"
        size="small"
        className={className}
        aria-pressed={pinned}
        aria-label={`${pinned ? text.unpin : text.pin}: ${label}`}
        aria-disabled={blocked || undefined}
        aria-describedby={blocked ? note : undefined}
        title={blocked ? text.full : undefined}
        onClick={() => { if (!blocked) pins.toggle({ href, label }); }}
      >
        {pinned ? text.unpin : text.pin}
      </Button>
      {blocked ? <span id={note} hidden>{text.full}</span> : null}
    </>
  );
}
