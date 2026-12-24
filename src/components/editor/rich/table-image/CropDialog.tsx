"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { Dialog } from "@ductura/ui";

import { clampSide, cropInset, MAX_CROP_PERCENT, normalizeCrop, NO_CROP } from "./image-ops";
import { tableImageMessages as t } from "./messages.hr";
import { copyPicture } from "./picture-copy";
import styles from "./table-image.module.css";
import { Foot, Note, Quiet } from "../../../../../packages/app/src/host/editor/shell/sample-parts";
import type { ImageCrop } from "@/domain/document/schema";

type Props = {
  /** The whole picture as the sheet has drawn it, or null when it is not drawn; the crop is only ever a frame over it. */
  picture: HTMLCanvasElement | null;
  initial?: ImageCrop;
  onApply: (crop: ImageCrop | null) => void;
  onClose: () => void;
  /** Why the crop cannot be applied any more; the dialog stays open and says it. */
  error?: string;
};

const SIDES = [
  ["left", t.cropLeft], ["right", t.cropRight], ["top", t.cropTop], ["bottom", t.cropBottom],
] as const;

export function CropDialog({ picture, initial = NO_CROP, onApply, onClose, error }: Props) {
  const [crop, setCrop] = useState<ImageCrop>(initial);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  // Before the first paint, so the dialog never opens with "Izreži" fading in from its disabled look.
  useLayoutEffect(() => { setDrawn(canvas.current !== null && copyPicture(picture, canvas.current)); }, [picture]);
  return (
    <Dialog
      open sheet title={t.cropTitle} onClose={onClose} error={error}
    >
      <Note>{t.cropNote}</Note>
      {!drawn && <p role="status">{t.cropNoPicture}</p>}
      <div className={styles.cropStage} hidden={!drawn}>
        <canvas ref={canvas} role="img" aria-label={t.cropAlt} />
        <div className={styles.cropFrame} style={{ inset: cropInset(crop) }} data-testid="crop-frame" />
      </div>
      <div className={styles.cropSliders}>
        {SIDES.map(([side, label]) => (
          <label key={side}>
            <span>{label}</span>
            <input
              type="range" min={0} max={MAX_CROP_PERCENT} value={crop[side]}
              onChange={(e) => setCrop({ ...crop, [side]: clampSide(Number(e.target.value)) })}
            />
          </label>
        ))}
      </div>
      <Foot cancel={t.cropCancel} onCancel={onClose} label={t.cropApply} icon="Check" disabled={!drawn || error !== undefined} onPrimary={() => onApply(normalizeCrop(crop))}
        extra={<Quiet onClick={() => setCrop(NO_CROP)}>{t.cropReset}</Quiet>} />
    </Dialog>
  );
}
