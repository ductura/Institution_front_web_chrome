// F4-PM2-R05: slika u radu. Čvor `image` (v4) pokazuje bajtove iz privatne pohrane priloga (`readAttachment`);
// plugin nikad ne mijenja dokument. Bez priloga ili uz grešku čvor pokazuje poruku, nikad praznu sliku.
import type { Node as PmNode, Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView, NodeView } from "@tiptap/pm/view";

import type { AttachmentRead } from "../../../../../../src/client/work-attachments.ts";
import { fitsToDraw, headerSize } from "./image-size.ts";
import { imageHostHr as t } from "./messages.hr.ts";
import { widthFromDrag, type DragAlign } from "./resize-width.ts";
import { cssZoomOf } from "@ductura/ui";

export type ImageAvailability = { enabled: true } | { enabled: false; reason: string };
export type LoadAttachment = (attachmentId: string) => Promise<AttachmentRead>;

/** Slika se umeće samo u v4: čvor `image` s poljem `attachmentId` u shemi. */
export function supportsImages(schema: Schema, schemaVersion: number | undefined): boolean {
  const node = schema.nodes.image;
  return (schemaVersion === 4 || schemaVersion === 5) && !!node && !node.isInline && !!node.spec.attrs && "attachmentId" in node.spec.attrs && "attachmentSha256" in node.spec.attrs;
}

export function imageAvailability(schema: Schema, schemaVersion: number | undefined, editable: boolean, hasWork: boolean): ImageAvailability {
  if (!supportsImages(schema, schemaVersion)) return { enabled: false, reason: t.disabledSchema };
  if (!editable) return { enabled: false, reason: t.disabledReadOnly };
  if (!hasWork) return { enabled: false, reason: t.disabledNoWork };
  return { enabled: true };
}

export const imageViewKey = new PluginKey("ductura-image-view");

/** Draws the picture's bytes on the canvas; false when the browser cannot decode them. */
async function draw(canvas: HTMLCanvasElement, bytes: Blob): Promise<boolean> {
  try {
    const bitmap = await createImageBitmap(bytes);
    const context = canvas.getContext("2d");
    if (!context) return false;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    context.drawImage(bitmap, 0, 0);
    bitmap.close?.();
    canvas.hidden = false;
    return true;
  } catch {
    return false;
  }
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function drawImage(initial: PmNode, load: () => LoadAttachment | undefined, view: EditorView, getPos: () => number | undefined): NodeView {
  let node = initial;
  const dom = document.createElement("figure");
  dom.setAttribute("data-image", "");
  dom.contentEditable = "false";
  const caption = document.createElement("figcaption");
  // The bytes are drawn on a canvas (createImageBitmap), so no address of the picture ever exists in the page.
  const picture = document.createElement("canvas");
  picture.setAttribute("role", "img");
  picture.hidden = true;
  picture.style.width = "100%";
  picture.style.display = "block";
  // The box takes the width; the handle sits on its lower right corner (prototype rich.js 36, 60).
  const box = document.createElement("div");
  box.style.position = "relative";
  box.style.maxWidth = "100%";
  box.append(picture);
  const handle = document.createElement("span");
  handle.setAttribute("data-image-resize", "");
  handle.title = t.resizeHandle;
  Object.assign(handle.style, { position: "absolute", right: "-6px", bottom: "-6px", width: "16px", height: "16px", borderRadius: "50%", background: "var(--accent, #1f4e79)", border: "2px solid var(--sheet, #fff)", cursor: "nwse-resize", touchAction: "none", boxSizing: "border-box" });
  box.append(handle);
  const status = document.createElement("p");
  status.setAttribute("data-image-status", "");
  const source = document.createElement("small");
  // As in the sample paper (tools.js putImage): the picture first, its caption under it.
  dom.append(box, caption, status, source);
  const align = (): DragAlign => (node.attrs.align === "left" || node.attrs.align === "right" ? node.attrs.align : "center");
  const place = () => {
    box.style.marginLeft = align() === "left" ? "0" : "auto"; // right: auto on the left pushes it to the right edge
    box.style.marginRight = align() === "right" ? "0" : "auto";
    handle.hidden = !view.editable;
  };
  handle.addEventListener("pointerdown", (event) => {
    const pos = getPos();
    if (!view.editable || pos === undefined || event.button > 0) return;
    event.preventDefault();
    handle.setPointerCapture?.(event.pointerId);
    // ED-TECNA-LJESTVICA: the box and the pointer are in screen px, clientWidth in CSS px; divided by the zoom
    // all three are CSS px, so a zoomed editor stores the same percentage it shows.
    const z = cssZoomOf(dom);
    const x0 = event.clientX;
    const w0 = box.getBoundingClientRect().width / z;
    const full = dom.clientWidth;
    let width = widthFromDrag(w0, 0, align(), full);
    const move = (e: PointerEvent) => { width = widthFromDrag(w0, (e.clientX - x0) / z, align(), full); box.style.width = `${width}%`; };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      const at = getPos();
      if (at !== undefined && Number(node.attrs.widthPercent) !== width) view.dispatch(view.state.tr.setNodeMarkup(at, undefined, { ...node.attrs, widthPercent: width }));
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });

  let shown: string | null = null;
  let run = 0;
  const release = () => { picture.hidden = true; picture.width = 0; picture.height = 0; };
  const say = (message: string, alert: boolean) => {
    release();
    status.textContent = message;
    status.hidden = message === "";
    if (alert) status.setAttribute("role", "alert"); else status.removeAttribute("role");
  };
  const fetchBytes = async (id: string, sha: string) => {
    const mine = ++run;
    say(t.loading, false);
    let read: AttachmentRead;
    try { read = (await load()?.(id)) ?? { kind: "unavailable" }; } catch { read = { kind: "unavailable" }; }
    if (mine !== run) return; // a newer node, or the view is gone
    if (read.kind === "ready" && (sha === "" || read.sha256 === sha)) {
      // SIG-EDITOR-WEB: the size from the header decides before createImageBitmap decodes the whole picture.
      if (!fitsToDraw(read.bytes)) { say(headerSize(read.bytes) ? t.tooLarge : t.unavailable, true); return; }
      const drawn = await draw(picture, new Blob([read.bytes as BlobPart], { type: read.mediaType }));
      if (mine !== run) return;
      if (drawn) { status.textContent = ""; status.hidden = true; status.removeAttribute("role"); } else say(t.unavailable, true);
    } else if (read.kind === "ready") say(t.unavailable, true);
    else say(t[read.kind], true);
  };
  const paint = () => {
    const title = text(node.attrs.title);
    const credit = text(node.attrs.source);
    const alt = text(node.attrs.alt);
    caption.textContent = title;
    caption.hidden = title === "";
    source.textContent = credit === "" ? "" : t.source(credit);
    source.hidden = credit === "";
    // The sample: aria-label is the alternative text, else the caption, else "Slika".
    picture.setAttribute("aria-label", alt !== "" ? alt : title !== "" ? title : t.altFallback);
    const id = text(node.attrs.attachmentId);
    const sha = text(node.attrs.attachmentSha256);
    const width = Number(node.attrs.widthPercent);
    box.style.width = Number.isFinite(width) ? `${width}%` : "100%";
    place();
    const key = id === "" ? "" : `${id}:${sha}`;
    if (key === shown) return;
    shown = key;
    if (id === "") { run++; say(t.notAttached, false); } else void fetchBytes(id, sha);
  };
  paint();
  return {
    dom,
    update: (next) => { if (next.type !== node.type) return false; node = next; paint(); return true; },
    stopEvent: () => false,
    ignoreMutation: () => true,
    destroy: () => { run++; release(); },
  };
}

/** Crta čvorove `image`; `load` se čita pri svakom crtanju. */
export function imageViewPlugin(load: () => LoadAttachment | undefined): Plugin {
  return new Plugin({
    key: imageViewKey,
    props: { nodeViews: { image: (node, view, getPos) => drawImage(node, load, view, getPos) } },
    // A change of `editable` leaves unchanged node views alone, so the handles follow it here.
    view: (view) => {
      let editable = view.editable;
      return {
        update: (next) => {
          if (next.editable === editable) return;
          editable = next.editable;
          for (const handle of next.dom.querySelectorAll<HTMLElement>("[data-image-resize]")) handle.hidden = !editable;
        },
      };
    },
  });
}
