import { formatDate, formatDateTime } from "@ductura/ui";

/** A moment as the shared format writes it (Figma S-02, VIZ-LJUSKA point 7): "30. studenoga 2026. u 23:59", Zagreb time whatever zone runs the code. */
export function protoDateTime(iso: string): string {
  // An unreadable instant is left out, never shown as the raw ISO text (DIZ S-02 A6).
  return formatDateTime(iso, "hr");
}

/** Today as the hero shows it in the shared format: "5. studenoga 2026." */
export function protoToday(at: Date): string {
  return formatDate(at, "hr");
}