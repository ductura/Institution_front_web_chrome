"use client";

// SL-1: reads the room, prepares the picked picture once and, when it does not fit, its smaller version. Stays null
// (and the dialog works as before) until the server's numbers are here.
import { useEffect, useRef, useState } from "react";

import type { AttachmentUsage } from "@/client/work-attachments";
import { prepareUpload, sha256Hex } from "@/components/editor/rich/table-image/attachment";
import { browserImageIO, prepareSmaller } from "@/components/editor/rich/table-image/image-downscale";

import type { SpaceSource } from "./ImageDialog";
import { freeBytes, judge, type Smallest, type Verdict } from "./image-space";

export type ImageRoom = { usage: AttachmentUsage; verdict: Verdict } | null;

export function useImageSpace(file: File, space: SpaceSource | undefined): ImageRoom {
  const [room, setRoom] = useState<ImageRoom>(null);
  // The source is read once per picked file; the caller may make a new object on every draw.
  const source = useRef(space);
  source.current = space;
  useEffect(() => {
    let live = true;
    setRoom(null);
    void (async () => {
      const from = source.current;
      const usage = await from?.read();
      if (!live || !from || !usage) return;
      const io = from.io ?? browserImageIO;
      const prepared = await prepareUpload(file, io);
      if (!live || !prepared.ok) return;
      const ready = prepared.value;
      const held = from.held().has(ready.sha256);
      let width = 0;
      let smallest: Smallest = null;
      if (!held && ready.bytes.length > freeBytes(usage) && usage.count < usage.maxCount) {
        const picture = new Blob([new Uint8Array(ready.bytes)], { type: ready.type });
        const decoded = await io.decode(picture);
        width = decoded?.width ?? 0;
        decoded?.close();
        const smaller = await prepareSmaller(picture, freeBytes(usage), io);
        if (smaller) smallest = { picture: smaller, ready: { bytes: smaller.bytes, type: smaller.type, sha256: await sha256Hex(smaller.bytes) } };
      }
      if (live) setRoom({ usage, verdict: judge({ usage, ready, pickedBytes: file.size, width, held, smallest }) });
    })().catch(() => { /* no numbers, no counter */ });
    return () => { live = false; };
  }, [file]);
  return room;
}
