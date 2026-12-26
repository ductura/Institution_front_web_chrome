// ED-POB-93: cropping on the picture itself. While it is on, the drawn picture is replaced by a copy of the whole one with
// a frame whose four edges are dragged (or moved with the arrow keys). Nothing is written to the document here.
import type { ImageCrop } from "../../../../../editor-core/src/document/document/schema";
import { clampSide, cropInset, MAX_CROP_PERCENT, NO_CROP } from "../../../../../../src/components/editor/rich/table-image/image-ops";
import { tableImageMessages as t } from "../../../../../../src/components/editor/rich/table-image/messages.hr";
import { copyPicture } from "../../../../../../src/components/editor/rich/table-image/picture-copy";
import styles from "./ImagePlacement.module.css";

export type SheetCrop = { value: () => ImageCrop; reset: () => void; stop: () => void };

type Side = keyof ImageCrop;
/** Which arrow moves an edge inward, and which outward. */
const KEYS: Record<Side, [string, string]> = {
  top: ["ArrowDown", "ArrowUp"], bottom: ["ArrowUp", "ArrowDown"],
  left: ["ArrowRight", "ArrowLeft"], right: ["ArrowLeft", "ArrowRight"],
};
const LABELS: Record<Side, string> = { top: t.cropTop, bottom: t.cropBottom, left: t.cropLeft, right: t.cropRight };

/** `block` is the node view of the chosen picture. Null when the picture is not drawn yet. */
export function startCropOnSheet(block: Node | null, initial: ImageCrop | null, cancel: () => void): SheetCrop | null {
  const picture = block instanceof HTMLElement ? block.querySelector("canvas") : null;
  const frame = picture?.parentElement;
  const box = frame?.parentElement;
  const copy = document.createElement("canvas");
  if (!picture || !frame || !box || !copyPicture(picture, copy)) return null;
  let crop: ImageCrop = { ...(initial ?? NO_CROP) };
  const stage = document.createElement("div");
  stage.className = styles.cropStage ?? "";
  stage.setAttribute("data-image-crop", "");
  copy.setAttribute("aria-hidden", "true");
  const kept = document.createElement("div");
  kept.className = styles.cropKept ?? "";
  stage.append(copy, kept);
  const handles = new Map<Side, HTMLElement>();
  const show = () => {
    kept.style.inset = cropInset(crop);
    for (const [side, handle] of handles) {
      handle.setAttribute("aria-valuenow", String(crop[side]));
      handle.setAttribute("aria-valuetext", `${crop[side]} %`);
    }
  };
  const set = (side: Side, value: number) => { crop = { ...crop, [side]: clampSide(value) }; show(); };
  for (const side of Object.keys(KEYS) as Side[]) {
    const handle = document.createElement("span");
    handle.className = styles.cropEdge ?? "";
    handle.dataset.side = side;
    handle.tabIndex = 0;
    handle.setAttribute("role", "slider");
    handle.setAttribute("aria-label", LABELS[side]);
    handle.setAttribute("aria-valuemin", "0");
    handle.setAttribute("aria-valuemax", String(MAX_CROP_PERCENT));
    const across = side === "left" || side === "right";
    handle.setAttribute("aria-orientation", across ? "horizontal" : "vertical");
    handle.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 10 : 1;
      const [inward, outward] = KEYS[side];
      const next = e.key === inward ? crop[side] + step : e.key === outward ? crop[side] - step
        : e.key === "Home" ? 0 : e.key === "End" ? MAX_CROP_PERCENT : null;
      if (next === null) return;
      e.preventDefault();
      set(side, next);
    });
    handle.addEventListener("pointerdown", (down) => {
      const size = across ? stage.getBoundingClientRect().width : stage.getBoundingClientRect().height;
      if (down.button > 0 || !size) return;
      down.preventDefault();
      handle.setPointerCapture?.(down.pointerId);
      const start = crop[side];
      const sign = side === "right" || side === "bottom" ? -1 : 1;
      const move = (e: PointerEvent) => {
        if (e.pointerId === down.pointerId) set(side, start + (sign * 100 * (across ? e.clientX - down.clientX : e.clientY - down.clientY)) / size);
      };
      const end = () => {
        handle.removeEventListener("pointermove", move);
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.removeEventListener(type, end);
      };
      handle.addEventListener("pointermove", move);
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, end);
    });
    handles.set(side, handle);
    kept.append(handle);
  }
  // The editor must not read a press or a key on the frame as one on the text.
  for (const type of ["mousedown", "touchstart", "pointerdown", "click", "dblclick", "keydown"]) {
    stage.addEventListener(type, (e) => {
      if (e instanceof KeyboardEvent && e.key === "Escape") { e.preventDefault(); cancel(); }
      if ((type === "mousedown" || type === "touchstart") && e.cancelable) e.preventDefault();
      e.stopPropagation();
    });
  }
  const resize = box.querySelector<HTMLElement>("[data-image-resize]");
  if (resize) resize.style.visibility = "hidden";
  frame.style.display = "none";
  box.append(stage);
  show();
  return {
    value: () => crop,
    reset: () => { crop = { ...NO_CROP }; show(); },
    stop: () => {
      stage.remove();
      frame.style.display = "";
      if (resize) resize.style.visibility = "";
    },
  };
}
