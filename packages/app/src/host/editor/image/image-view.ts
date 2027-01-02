// F4-PM2-R05: slika u radu. Čvor `image` (v4) pokazuje bajtove iz privatne pohrane priloga (`readAttachment`);
// plugin nikad ne mijenja dokument. Bez priloga ili uz grešku čvor pokazuje poruku, nikad praznu sliku.
import type { Node as PmNode, Schema } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import type { EditorView, NodeView } from "@tiptap/pm/view";

import type { AttachmentRead } from "../../../../../../src/client/work-attachments.ts";
import { fitsToDraw, headerSize } from "./image-size.ts";
import { imageHostHr as t } from "./messages.hr.ts";
import { chartLink, linkedTableId } from "../table/chart-link";
import { chartTable } from "../table/table-chart";
import { chartDrawing } from "../table/table-chart-kinds";
import { tableHr } from "../table/messages.hr";
import { captionHr } from "../caption/messages.hr.ts";
import { widthFromDrag, type DragAlign } from "./resize-width.ts";
import { clampWidth, MIN_WIDTH_PERCENT, MAX_WIDTH_PERCENT } from "../../../../../../src/components/editor/rich/table-image/image-ops.ts";
import type { ChartSource, ImageCrop } from "../../../../../editor-core/src/document/document/schema";
import { NODE_ID_ATTRIBUTE, NODE_ID_HTML_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema.ts";
import { cssZoomOf } from "@ductura/ui";
import { CAPTION_EDIT } from "../../../../../editor-core/src/editor/table-view.ts";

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

// TEH-46: share one lazy lookup across all charts. An ambiguous id is not a source.
function tableLookup() {
  let tables: Map<string, PmNode | null> | undefined;
  return (doc: PmNode, id: string) => {
    if (!tables) {
      const index = new Map<string, PmNode | null>();
      doc.forEach(node => {
        if (node.type.name !== "table") return;
        const key = node.attrs.nodeId;
        index.set(key, index.has(key) ? null : node);
      });
      tables = index;
    }
    return tables.get(id);
  };
}

export const imageViewKey = new PluginKey<ReturnType<typeof tableLookup>>("ductura-image-view");

/** The same values as a table for a screen reader; hidden on the sheet, where the source table already stands. */
function dataTable(document: Document, { head, body }: NonNullable<ReturnType<typeof chartTable>>): HTMLTableElement {
  const table = document.createElement("table");
  table.setAttribute("data-chart-data", "");
  table.createCaption().textContent = tableHr.chartDataCaption;
  [head, ...body].forEach((cells, row) => {
    const line = (row ? table.tBodies[0] ?? table.createTBody() : table.createTHead()).insertRow();
    cells.forEach((value, column) => {
      const cell = document.createElement(row && column ? "td" : "th");
      if (cell instanceof HTMLTableCellElement && cell.tagName === "TH") cell.scope = row ? "row" : "col";
      cell.textContent = value;
      line.append(cell);
    });
  });
  return table;
}

// The author's alt remains the accessible name. A trend is a separate, transient
// description, valid only for the exact source data used to draw this image.
// `stale` answers once that data is known to differ (E20); a failed check says nothing.
function describeChart(canvas: HTMLCanvasElement, view: EditorView, stale: (differs: boolean) => void) {
  let lastLookup: ReturnType<typeof tableLookup> | undefined;
  let lastTable: PmNode | null | undefined;
  let lastLink: ChartSource | undefined;
  let revision = 0;
  let shown: HTMLTableElement | undefined;
  return (link?: ChartSource) => {
    const lookup = link ? imageViewKey.getState(view.state) : undefined;
    if (lookup === lastLookup && link === lastLink) return;
    lastLookup = lookup;
    const id = link && linkedTableId(link);
    const table = id ? lookup?.(view.state.doc, id) : null;
    if (table === lastTable && link === lastLink) return;
    lastTable = table;
    lastLink = link;
    const current = ++revision;
    canvas.removeAttribute("aria-description");
    shown?.remove();
    if (!table || !link) return stale(false);
    const { rows, header } = table.attrs;
    void chartLink(link.kind, link.tableId, header === true, rows).then(({ tableSha256 }) => {
      if (current !== revision) return;
      stale(tableSha256 !== link.tableSha256);
      if (tableSha256 !== link.tableSha256) return;
      const drawing = chartDrawing(rows, header === true, link.kind);
      if ("error" in drawing) return;
      canvas.setAttribute("aria-description", drawing.description);
      const cells = chartTable(rows, header === true);
      if (!cells) return;
      shown = dataTable(canvas.ownerDocument, cells);
      canvas.after(shown);
    }).catch(() => { /* No verified source, no inferred description. */ });
  };
}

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

function drawImage(initial: PmNode, load: () => LoadAttachment | undefined, view: EditorView, getPos: () => number | undefined, updates: Set<() => void>): NodeView {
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
  // Touch must not place a native caret in the next paragraph. Select on tap
  // only, so a scroll starting on a tall picture never changes the selection.
  // Clicking the already selected last picture can leave Chrome's native caret in the
  // first paragraph. ProseMirror skips its usual sync when the selection is unchanged.
  const plain = (e: MouseEvent) => !e.defaultPrevented && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey;
  let press: { x: number; y: number; node: PmNode } | undefined;
  let tapping = false;
  picture.addEventListener("pointerdown", (e) => {
    tapping = view.editable && e.pointerType === "touch" && e.isPrimary;
    if (tapping) e.preventDefault();
    press = view.editable && e.pointerType === "mouse" && e.isPrimary && plain(e)
      && view.state.doc.lastChild === node && chosen() ? { x: e.clientX, y: e.clientY, node } : undefined;
  });
  picture.addEventListener("pointercancel", () => { tapping = false; press = undefined; });
  picture.addEventListener("dragstart", () => { press = undefined; });
  picture.addEventListener("pointermove", e => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) press = undefined;
  });
  picture.addEventListener("click", (e) => {
    const start = press;
    press = undefined;
    if (start?.node === node && e.detail === 1 && plain(e) && view.editable && view.hasFocus()
      && view.state.doc.lastChild === node && chosen()) view.focus();
    if (!tapping || !view.editable) return;
    tapping = false;
    const at = getPos();
    if (at === undefined || view.state.doc.nodeAt(at) !== node) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, at)));
  });
  // The window a crop looks through; the canvas under it always holds the whole picture.
  const frame = document.createElement("div");
  frame.append(picture);
  box.append(frame);
  const handle = document.createElement("span");
  handle.setAttribute("data-image-resize", "");
  handle.title = t.resizeHandle;
  handle.tabIndex = 0;
  handle.setAttribute("role", "slider");
  handle.setAttribute("aria-label", t.imageWidth);
  handle.setAttribute("aria-valuemin", String(MIN_WIDTH_PERCENT));
  handle.setAttribute("aria-valuemax", String(MAX_WIDTH_PERCENT));
  // Enlarge the hit area without enlarging the painted dot.
  Object.assign(handle.style, { position: "absolute", borderRadius: "50%", background: "var(--accent, #1f4e79)",
    touchAction: "none", boxSizing: "border-box", width: "32px", height: "32px", bottom: "-14px",
    border: "9px solid transparent", backgroundClip: "padding-box" });
  box.append(handle);
  const status = document.createElement("p");
  status.setAttribute("data-image-status", "");
  const source = document.createElement("small");
  // As in the sample paper (tools.js putImage): the picture first, its caption under it.
  dom.append(box, caption, status, source);
  // A description is for the reader, not another printed caption. Only its editor is shown on selection.
  if ("alt" in initial.attrs) {
    const place = document.createElement("span");
    place.setAttribute("data-image-alt", "");
    const edit = document.createElement("button");
    edit.type = "button";
    edit.setAttribute("aria-label", captionHr.alt);
    place.append(edit);
    dom.append(place);
  }
  let cancel: (() => void) | undefined;
  // As in Word: the handle belongs to a picture that is drawn and chosen. It stays while it has the focus or is dragged.
  const chosen = () => view.state.selection instanceof NodeSelection && view.state.selection.from === getPos();
  const grip = () => {
    // The description's editor is for writing only: a read-only sheet would show it as an empty button.
    dom.querySelector("[data-image-alt]")?.toggleAttribute("hidden", !view.editable);
    handle.hidden = !view.editable || picture.hidden || !(chosen() || cancel !== undefined || document.activeElement === handle);
  };
  // E20: a chart that no longer shows its table's numbers says so on the sheet, not only once it is chosen.
  // For the person who can redraw it, and never in print (image-wrap.css).
  const old = document.createElement("p");
  old.setAttribute("data-chart-stale", "");
  old.textContent = tableHr.chartStale;
  let differs = false;
  const warn = () => { old.hidden = !(differs && view.editable); };
  warn();
  box.after(old);
  const describe = describeChart(picture, view, (answer) => { differs = answer; warn(); });
  const update = () => { grip(); warn(); describe(node.attrs.chartSource); };
  updates.add(update);
  describe(node.attrs.chartSource);
  handle.addEventListener("blur", () => { queueMicrotask(grip); });
  const align = (): DragAlign => (node.attrs.align === "left" || node.attrs.align === "right" ? node.attrs.align : "center");
  const place = () => {
    box.style.marginLeft = align() === "left" ? "0" : "auto"; // right: auto on the left pushes it to the right edge
    box.style.marginRight = align() === "right" ? "0" : "auto";
    handle.style.right = align() === "right" ? "auto" : "-14px";
    handle.style.left = align() === "right" ? "-14px" : "auto";
    handle.style.cursor = align() === "right" ? "nesw-resize" : "nwse-resize";
    grip();
  };
  // A legacy, wider wrapped picture may shrink without an initial jump.
  const maximum = () => node.attrs.wrap === true ? Math.max(70, Number(node.attrs.widthPercent)) : MAX_WIDTH_PERCENT;
  const display = (width: number) => {
    handle.setAttribute("aria-valuemax", String(maximum()));
    const side = align();
    if (node.attrs.wrap === true && side !== "center" && node.attrs.landscape !== true) {
      dom.dataset.wrap = side;
      dom.toggleAttribute("data-wrap-wide", width > 70);
      dom.style.setProperty("--picture-width", `${width}%`);
    } else {
      delete dom.dataset.wrap;
      dom.removeAttribute("data-wrap-wide");
      dom.style.removeProperty("--picture-width");
    }
    box.style.width = dom.hasAttribute("data-wrap") ? "100%" : `${width}%`;
    handle.setAttribute("aria-valuenow", String(width));
    handle.setAttribute("aria-valuetext", `${width} %`);
  };
  const cut = () => {
    const crop = picture.hidden ? null : (node.attrs.crop as ImageCrop | null | undefined) ?? null;
    if (crop === null) {
      Object.assign(frame.style, { position: "", overflow: "", aspectRatio: "" });
      Object.assign(picture.style, { position: "", width: "100%", height: "", inset: "" });
      return;
    }
    const across = 100 - crop.left - crop.right;
    const down = 100 - crop.top - crop.bottom;
    Object.assign(frame.style, { position: "relative", overflow: "hidden", aspectRatio: `${picture.width * across} / ${picture.height * down}` });
    Object.assign(picture.style, {
      position: "absolute", width: `${10_000 / across}%`, height: `${10_000 / down}%`,
      inset: `${(-100 * crop.top) / down}% auto auto ${(-100 * crop.left) / across}%`,
    });
  };
  /** `select`: the picture is chosen afterwards even if the gesture took the selection away. */
  const save = (width: number, select = chosen()) => {
    const at = getPos();
    if (!view.editable || at === undefined || view.state.doc.nodeAt(at) !== node || Number(node.attrs.widthPercent) === width) return;
    const tr = view.state.tr.setNodeMarkup(at, undefined, { ...node.attrs, widthPercent: width });
    // The new width replaces the node, which would drop the selection and the handle with it.
    view.dispatch(select ? tr.setSelection(NodeSelection.create(tr.doc, at)) : tr);
  };
  handle.addEventListener("keydown", (event) => {
    if (!view.editable || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape" && cancel) { event.preventDefault(); event.stopPropagation(); cancel(); return; }
    if (cancel) return;
    const width = Number(node.attrs.widthPercent);
    const step = event.shiftKey ? 10 : 1;
    const keys: Record<string, number> = {
      ArrowLeft: width - step, ArrowDown: width - step, ArrowRight: width + step, ArrowUp: width + step,
      Home: MIN_WIDTH_PERCENT, End: MAX_WIDTH_PERCENT, PageUp: width + 10, PageDown: width - 10,
    };
    const next = keys[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    event.stopPropagation();
    save(Math.min(maximum(), clampWidth(next)));
  });
  // A press on the handle would put the caret beside the picture (a mouse at once, a finger with its long press).
  for (const press of ["mousedown", "touchstart"]) handle.addEventListener(press, (event) => { if (event.cancelable) event.preventDefault(); });
  handle.addEventListener("pointerdown", (event) => {
    // The percentage always refers to the sheet, even when the figure itself floats.
    const available = () => {
      const container = dom.parentElement;
      if (!dom.hasAttribute("data-wrap") || !container) return dom.clientWidth;
      const style = getComputedStyle(container);
      return container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    };
    const full = available();
    if (cancel || !view.editable || getPos() === undefined || event.button > 0 || !full) return;
    event.preventDefault();
    const id = event.pointerId;
    handle.setPointerCapture?.(id);
    const z = cssZoomOf(dom);
    // On a phone the full-width rendering is independent of the stored desktop percentage.
    const w0 = dom.hasAttribute("data-wrap") ? full * Number(node.attrs.widthPercent) / 100 : box.getBoundingClientRect().width / z;
    const viewportWidth = dom.ownerDocument.defaultView?.innerWidth;
    // A rotated sheet changes the relation between the pointer and the stored
    // percentage. Never commit a preview measured against the old sheet.
    const reflowed = () => dom.ownerDocument.defaultView?.innerWidth !== viewportWidth || available() !== full || cssZoomOf(dom) !== z;
    const onResize = () => { if (reflowed()) reset(); };
    let width = Number(node.attrs.widthPercent);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      width = Math.min(maximum(), widthFromDrag(w0, (e.clientX - event.clientX) / z, align(), full));
      display(width);
    };
    const reset = () => {
      cancel = undefined;
      dom.ownerDocument.defaultView?.removeEventListener("resize", onResize);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      handle.removeEventListener("lostpointercapture", end);
      if (handle.hasPointerCapture?.(id)) handle.releasePointerCapture(id);
      display(Number(node.attrs.widthPercent));
      grip();
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      reset();
      if (e.type === "pointerup" && !reflowed()) save(width, true);
    };
    cancel = reset;
    dom.ownerDocument.defaultView?.addEventListener("resize", onResize);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    handle.addEventListener("lostpointercapture", end);
  });

  let shown: string | null = null;
  let run = 0;
  const release = () => { picture.hidden = true; picture.width = 0; picture.height = 0; cut(); grip(); };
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
    if (read.kind === "ready" && (sha === "" || read.sha256 === sha || read.blurred === true)) {
      // SIG-EDITOR-WEB: the size from the header decides before createImageBitmap decodes the whole picture.
      if (!fitsToDraw(read.bytes)) { say(headerSize(read.bytes) ? t.tooLarge : t.unavailable, true); return; }
      const drawn = await draw(picture, new Blob([read.bytes as BlobPart], { type: read.mediaType }));
      if (mine !== run) return;
      cut();
      grip();
      if (drawn) { status.textContent = ""; status.hidden = true; status.removeAttribute("role"); } else say(t.unavailable, true);
    } else if (read.kind === "ready") say(t.unavailable, true);
    else say(t[read.kind], true);
  };
  const paint = () => {
    // The id the schema would write: a comment on the picture is led back to by it.
    const nodeId: unknown = node.attrs[NODE_ID_ATTRIBUTE];
    if (typeof nodeId === "string" && nodeId !== "") dom.setAttribute(NODE_ID_HTML_ATTRIBUTE, nodeId);
    const title = text(node.attrs.title);
    const credit = text(node.attrs.source);
    const alt = text(node.attrs.alt);
    // A line being written on the sheet (caption/caption-inline.ts) keeps its words; it draws them itself when it ends.
    const written = (place: HTMLElement) => view.editable && place.querySelector(`[${CAPTION_EDIT}]`) !== null;
    if (!written(caption)) {
      caption.textContent = title;
      caption.hidden = title === "";
    }
    if (!written(source)) {
      source.textContent = credit === "" ? "" : t.source(credit);
      // A missing source keeps a pale place on the sheet (caption.css shows it while the picture is chosen), as a
      // table's does; it takes the focus of a click, so that leaving the title for it does not take it away.
      if (credit === "") { source.setAttribute("data-empty-caption", captionHr.source); source.tabIndex = -1; }
      else { source.removeAttribute("data-empty-caption"); source.removeAttribute("tabindex"); }
    }
    // The sample: aria-label is the alternative text, else the caption, else "Slika".
    picture.setAttribute("aria-label", alt !== "" ? alt : title !== "" ? title : t.altFallback);
    const id = text(node.attrs.attachmentId);
    const sha = text(node.attrs.attachmentSha256);
    const width = Number(node.attrs.widthPercent);
    display(clampWidth(width));
    place();
    cut();
    const key = id === "" ? "" : `${id}:${sha}`;
    if (key === shown) return;
    shown = key;
    if (id === "") { run++; say(t.notAttached, false); } else void fetchBytes(id, sha);
  };
  paint();
  return {
    dom,
    update: (next) => { if (next.type !== node.type) return false; if (node !== next) cancel?.(); node = next; paint(); return true; },
    // The handle's own keys and gestures: ProseMirror would read a press on it as a click beside the picture.
    // And the keys of a caption being written belong to that line.
    stopEvent: (event) => (event.target instanceof Element && event.target.closest(`[${CAPTION_EDIT}], [data-image-alt]`) !== null)
      || (event.target === handle && /^(?:keydown|click|dblclick|contextmenu|(?:pointer|mouse|touch).*)$/u.test(event.type)),
    ignoreMutation: () => true,
    destroy: () => { updates.delete(update); describe(); cancel?.(); run++; release(); },
  };
}

/** Crta čvorove `image`; `load` se čita pri svakom crtanju. */
export function imageViewPlugin(load: () => LoadAttachment | undefined): Plugin {
  const updates = new Set<() => void>();
  return new Plugin({
    key: imageViewKey,
    state: {
      init: tableLookup,
      apply(tr, lookup) {
        // Closed replacements within a text block cannot affect top-level tables.
        const inline = tr.steps.every((step, i) => {
          if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return false;
          const doc = tr.docs[i]!;
          const from = doc.resolve(step.from);
          return from.parent.isTextblock && from.sameParent(doc.resolve(step.to));
        });
        return inline ? lookup : tableLookup();
      },
    },
    props: { nodeViews: { image: (node, view, getPos) => drawImage(node, load, view, getPos, updates) } },
    // The selection and the source table can change without updating the image node.
    view: () => ({ update: () => { for (const update of updates) update(); } }),
  });
}
