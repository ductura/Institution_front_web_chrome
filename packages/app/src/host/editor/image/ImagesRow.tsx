"use client";

// SL-1: "Slike u radu" in the "Rad" tab. There is no row until the server says how much room is taken; it opens the
// same number and bar.
import { Dialog } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { createApi } from "@/client/api";
import { readAttachmentUsage, type AttachmentUsage } from "@/client/work-attachments";

import { countText, roomText, stateOfRoom } from "./image-space";
import { ImageSpace } from "./ImageSpace";
import { imageHostHr } from "./messages.hr";

type Read = (assignmentId: string) => Promise<AttachmentUsage | null>;
const readFromServer: Read = (assignmentId) => readAttachmentUsage(createApi(), assignmentId);

export function ImagesRow({ assignmentId, row, read = readFromServer }: {
  assignmentId: string;
  /** Draws the row as the others of the tab. */
  row: (meta: string, onClick: () => void) => ReactNode;
  read?: Read;
}) {
  const [usage, setUsage] = useState<AttachmentUsage | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void read(assignmentId).then((next) => { if (live) setUsage(next); });
    return () => { live = false; };
  }, [assignmentId, read, open]);
  if (!usage) return null;
  return (
    <>
      {row(`${roomText(usage)}, ${countText(usage)}`, () => setOpen(true))}
      <Dialog open={open} sheet title={imageHostHr.space.title} onClose={() => setOpen(false)}>
        <ImageSpace alone usage={usage} state={stateOfRoom(usage)} text={`${countText(usage)}. ${imageHostHr.space.deletedCount}`} />
      </Dialog>
    </>
  );
}
