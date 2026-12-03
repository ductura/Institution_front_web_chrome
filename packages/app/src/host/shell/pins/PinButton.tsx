"use client";

import { useId } from "react";

import { Button } from "@ductura/ui";

import { useLocale } from "../../../i18n";
import { MAX_PINS } from "./pins";
import { usePins } from "./PinsContext";

const TEXT = {
  hr: { pin: "Prikvači", unpin: "Otkvači", full: `Prikvačeno je najviše ${MAX_PINS} mjesta. Otkvači jedno pa prikvači ovo.` },
  en: { pin: "Pin", unpin: "Unpin", full: `At most ${MAX_PINS} places can be pinned. Unpin one to pin this.` },
} as const;

/**
 * Daniel 3. 12.: pins a work or a course to the side bar, or unpins it. `href` is the route inside the
 * app (no base). Outside the signed-in host there are no pins, so there is no button.
 */
export function PinButton({ href, label, className }: { href: string; label: string; className?: string }) {
  const pins = usePins();
  const { locale } = useLocale();
  const note = useId();
  if (pins === null) return null;
  const text = TEXT[locale === "en" ? "en" : "hr"];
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
