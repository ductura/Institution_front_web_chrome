import { parsePlace, type ResumePlace } from "./model";

// The record is local to this device (nothing about it is sent to the server). One key per work.
export type PlaceStorage = Pick<Storage, "getItem">;
export const placeKey = (assignmentId: string): string => `ductura.resume.${assignmentId.toLowerCase()}`;

/** Never throws: storage may be missing, blocked or hold something that is not a place. */
export function readPlace(storage: PlaceStorage | undefined, assignmentId: string): ResumePlace | null {
  try {
    const raw = storage?.getItem(placeKey(assignmentId));
    return raw == null ? null : parsePlace(JSON.parse(raw));
  } catch {
    return null;
  }
}
