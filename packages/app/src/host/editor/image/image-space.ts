// SL-1: the room a work has for pictures. The numbers come from the server; here they are only compared and written.
// A "MB" is 1024 × 1024 bytes, as the server's limit of 100 MB counts it. Taken room is rounded up and free room down,
// so the text never says there is room when there is none.
import type { AttachmentUsage } from "@/client/work-attachments";
import type { Ready } from "@/components/editor/rich/table-image/attachment";
import type { Smaller } from "@/components/editor/rich/table-image/image-downscale";

import { imageHostHr } from "./messages.hr";

const MB = 1024 * 1024;
/** From this share of the bytes or of the count the work is near its limit. */
const NEAR = 0.9;
/** A picture this wide still prints sharp over the width of the page (about 150 dots per inch). */
const SHARP_WIDTH = 1000;
const t = imageHostHr.space;

const written = (value: number) => String(value).replace(".", ",");
const up = (bytes: number) => Math.ceil((bytes / MB) * 10 - 1e-9) / 10;

/** The size of a picture or of what is missing: rounded up, at least 0,1. */
export const sizeText = (bytes: number): string => written(Math.max(0.1, up(bytes)));

/** The taken room: whole MB while it is far from the limit, one decimal below 10 MB and close to the limit. */
export function usedText(usage: AttachmentUsage): string {
  const whole = usage.usedBytes >= 10 * MB && usage.usedBytes < usage.maxBytes * 0.95;
  return written(whole ? Math.ceil(usage.usedBytes / MB - 1e-9) : up(usage.usedBytes));
}

export const maxText = (usage: AttachmentUsage): string => written(Math.floor((usage.maxBytes / MB) * 10) / 10);
export const roomText = (usage: AttachmentUsage): string => t.used(usedText(usage), maxText(usage));
export const countText = (usage: AttachmentUsage): string => t.count(usage.count, usage.maxCount);

export type SpaceState = "room" | "near" | "full";
const nearLimit = (bytes: number, count: number, usage: AttachmentUsage) => bytes >= usage.maxBytes * NEAR || count >= usage.maxCount * NEAR;
export const stateOfRoom = (usage: AttachmentUsage): SpaceState =>
  usage.usedBytes >= usage.maxBytes || usage.count >= usage.maxCount ? "full" : nearLimit(usage.usedBytes, usage.count, usage) ? "near" : "room";

export type Smallest = { readonly picture: Smaller; readonly ready: Ready } | null;
export type Verdict = {
  readonly state: SpaceState;
  readonly text: string;
  /** What "Umetni" sends; null when the picture cannot go in. */
  readonly send: Ready | null;
  readonly smaller: boolean;
};

/** Bytes still free; a picture larger than this needs its smaller version. */
export const freeBytes = (usage: AttachmentUsage): number => Math.max(0, usage.maxBytes - usage.usedBytes);

/**
 * What the dialog says about one prepared picture. `held`: the work already has these very bytes, which then take no
 * room. `smallest` is the smaller version that fits, when one was needed and found.
 */
export function judge(input: { usage: AttachmentUsage; ready: Ready; pickedBytes: number; width: number; held: boolean; smallest: Smallest }): Verdict {
  const { usage, ready, held, smallest } = input;
  if (held) return { state: stateOfRoom(usage) === "room" ? "room" : "near", text: t.held, send: ready, smaller: false };
  if (usage.count >= usage.maxCount) return { state: "full", text: `${t.tooMany(usage.maxCount)} ${t.deletedCount}`, send: null, smaller: false };
  const adds = ready.bytes.length;
  const free = freeBytes(usage);
  if (adds > free) {
    const short = t.short(sizeText(adds - free));
    if (!smallest) return { state: "full", text: `${short} ${t.noRoom}`, send: null, smaller: false };
    const sharp = smallest.picture.width >= Math.min(SHARP_WIDTH, input.width);
    const size = sizeText(smallest.ready.bytes.length);
    return { state: "full", text: `${short} ${sharp ? t.smaller(size) : t.smallerSoft(size)}`, send: smallest.ready, smaller: true };
  }
  if (nearLimit(usage.usedBytes + adds, usage.count + 1, usage)) {
    const more = Math.min(Math.floor((free - adds) / adds), usage.maxCount - usage.count - 1);
    return { state: "near", text: `${t.adds(sizeText(adds))} ${t.left(more)}`, send: ready, smaller: false };
  }
  // Said only when the sizes differ as written, not for a few bytes of dropped metadata.
  const original = written(Math.round((input.pickedBytes / MB) * 10) / 10);
  const reduced = adds < input.pickedBytes * 0.9 && original !== sizeText(adds);
  const about = reduced ? ` ${(ready.type === "image/jpeg" ? t.reducedPhoto : t.reducedImage)(original)}` : "";
  return { state: "room", text: `${t.adds(sizeText(adds))}${about}`, send: ready, smaller: false };
}
