"use client";

import { useEffect, useRef, useState } from "react";

import { createApi } from "@/client/api";
import { readAttachment } from "@/client/work-attachments";
import { sha256Hex } from "@/components/editor/rich/table-image/attachment";
import { NO_CROP } from "@/components/editor/rich/table-image/image-ops";
import type { ImageNode } from "@/domain/document/schema";

import { imageHostHr as t } from "../../editor/image/messages.hr";
import { captionText } from "../../editor/toc/caption-text";
import { tocHr } from "../../editor/toc/messages.hr";

function Picture({ node, attachmentId, expectedHash }: {
  node: ImageNode;
  attachmentId: string;
  expectedHash: string;
}) {
  const region = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const { top: cropTop, right, bottom, left } = node.crop ?? NO_CROP;

  useEffect(() => {
    let active = true;
    const show = async () => {
      try {
        const attachment = await readAttachment(createApi(), attachmentId);
        if (!active) return;
        // The bytes match the hash the answer states; that hash is the recorded one, unless the answer is a blurred copy.
        if (attachment.kind !== "ready" || (attachment.blurred !== true && attachment.sha256 !== expectedHash) ||
            await sha256Hex(attachment.bytes) !== attachment.sha256) {
          if (active) setStatus("unavailable");
          return;
        }
        if (!active) return;
        const bitmap = await createImageBitmap(new Blob([attachment.bytes as BlobPart], { type: attachment.mediaType }));
        try {
          if (!active || canvas.current === null) return;
          const target = canvas.current;
          const context = target.getContext("2d");
          if (context === null) { setStatus("unavailable"); return; }
          const x = Math.floor(bitmap.width * left / 100);
          const y = Math.floor(bitmap.height * cropTop / 100);
          const width = Math.ceil(bitmap.width * (100 - right) / 100) - x;
          const height = Math.ceil(bitmap.height * (100 - bottom) / 100) - y;
          target.width = width;
          target.height = height;
          context.drawImage(bitmap, x, y, width, height, 0, 0, width, height);
          setStatus("ready");
        } finally {
          bitmap.close();
        }
      } catch {
        if (active) setStatus("unavailable");
      }
    };

    // Load images near the reading position. A long document can contain a large number of attachments.
    const lazy = typeof IntersectionObserver === "function" && region.current !== null
      ? new IntersectionObserver((entries, observer) => {
        if (!active || !entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void show();
      }, { rootMargin: "200px" })
      : null;
    if (lazy && region.current) lazy.observe(region.current);
    else void show();
    return () => { active = false; lazy?.disconnect(); };
  }, [attachmentId, expectedHash, cropTop, right, bottom, left]);

  const side = node.align;
  return (
    <>
      {/* The editor's box (image-view): the width and the side of the sheet it stands on. */}
      <div ref={region} data-align={side} style={{
        maxWidth: "100%",
        width: `${node.widthPercent}%`,
        marginLeft: side === "left" ? 0 : "auto",
        marginRight: side === "right" ? 0 : "auto",
      }}>
        <canvas ref={canvas} hidden={status !== "ready"} role="img" aria-label={node.title || t.altFallback}
          style={{ width: "100%", ...(status === "ready" && { display: "block" }) }} />
      </div>
      {status !== "ready" && <p role="status" data-image-status="">{t[status]}</p>}
    </>
  );
}

/** The editor's figure: the picture, its caption under it, then the source. `number` is 0 for an image the work no longer has. */
export default function V4Image({ node, number }: { node: ImageNode; number: number | string }) {
  const { attachmentId, attachmentSha256, crop = NO_CROP } = node;
  const title = node.title?.trim() ?? "";
  // As `showCaptions` writes it; an untitled picture keeps only its number.
  const caption = title ? captionText(tocHr.sheetFigure, { n: number, title }) : `${tocHr.sheetFigure}${number !== 0 ? ` ${number}` : ""}.`;
  return (
    <figure contentEditable={false} data-image="true" data-studio-item={node.id} data-kind="figure" data-caption={node.title}>
      {attachmentId && attachmentSha256
        ? <Picture key={[attachmentId, attachmentSha256, crop.top, crop.right, crop.bottom, crop.left].join(":")}
            node={node} attachmentId={attachmentId} expectedHash={attachmentSha256} />
        : <p data-image-status="">{t.notAttached}</p>}
      <figcaption style={{ overflowWrap: "anywhere" }}>{caption}</figcaption>
      {node.source && <small>{t.source(node.source)}</small>}
    </figure>
  );
}
