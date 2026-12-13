"use client";

import { applyDisplay, browserStorage, onDisplayChange, readDisplay } from "@ductura/ui";
import { useEffect } from "react";

/**
 * DIZ-KONTRAST-MORE: the display settings (higher contrast, less motion) are kept in the
 * browser, so the public screens outside the side shell (sign-in, public home) follow
 * them too, as the shell does. Draws nothing.
 */
export function DisplayPrefs() {
  useEffect(() => {
    applyDisplay(document.documentElement, readDisplay(browserStorage));
    return onDisplayChange((prefs) => applyDisplay(document.documentElement, prefs));
  }, []);
  return null;
}
