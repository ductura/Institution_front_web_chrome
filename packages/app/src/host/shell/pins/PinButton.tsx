"use client";

import { useId } from "react";

import { RailArt } from "@ductura/ui";

import { useLocale } from "../../../i18n";
import { cancelPinFlight, flyPin } from "./pin-flight";
import { MAX_PINS } from "./pins";
import { usePins } from "./PinsContext";
import styles from "./PinButton.module.css";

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
      {/* A plain button, not the shared Button: the pin is the art alone, with no square in any state (Daniel 4. 12.). */}
      <button
        type="button"
        className={[styles.pin, className].filter(Boolean).join(" ")}
        aria-pressed={pinned}
        aria-label={`${pinned ? text.unpin : text.pin}: ${label}`}
        aria-disabled={blocked || undefined}
        aria-describedby={blocked ? note : undefined}
        title={blocked ? text.full : pinned ? text.unpin : text.pin}
        onClick={(event) => {
          if (blocked) return;
          // DIZ-POKRET-PRIBADACA: only a real new pin flies; unpinning, or a quick second click, stops any flight.
          if (pinned) cancelPinFlight();
          else flyPin(event.currentTarget, href);
          pins.toggle({ href, label });
        }}
      >
        <RailArt name="pin" className={styles.icon} />
      </button>
      {blocked ? <span id={note} hidden>{text.full}</span> : null}
    </>
  );
}
