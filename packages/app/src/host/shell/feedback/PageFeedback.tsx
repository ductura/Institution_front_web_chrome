"use client";
import { useEffect } from "react";
import { contentResponse } from "./content-response";
import { iconResponse } from "./icon-response";
import { touchGuard } from "./touch-guard";

/** How the signed-in pages answer a press: icons, opened content and taps beside small windows. */
export function PageFeedback() {
  useEffect(() => {
    const stops = [touchGuard(), iconResponse(), contentResponse()];
    return () => { for (const stop of stops) stop(); };
  }, []);
  return null;
}
