// F4-PM2-R05: slika u radu. Čvor `image` (v4) pokazuje bajtove iz privatne pohrane priloga (`readAttachment`);
// plugin nikad ne mijenja dokument. Bez priloga ili uz grešku čvor pokazuje poruku, nikad praznu sliku.
import type { Node as PmNode, Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { NodeView } from "@tiptap/pm/view";

import type { AttachmentRead } from "../../../../../../src/client/work-attachments.ts";
import { imageHostHr as t } from "./messages.hr.ts";

export type ImageAvailability = { enabled: true } | { enabled: false; reason: string };
export type LoadAttachment = (attachmentId: string) => Promise<AttachmentRead>;

/** Slika se umeće samo u v4: čvor `image` s poljem `attachmentId` u shemi. */
export function supportsImages(schema: Schema, schemaVersion: number | undefined): boolean {
  const node = schema.nodes.image;
  return schemaVersion === 4 && !!node && !node.isInline && !!node.spec.attrs && "attachmentId" in node.spec.attrs && "attachmentSha256" in node.spec.attrs;
}

export function imageAvailability(schema: Schema, schemaVersion: number | undefined, editable: boolean, hasWork: boolean): ImageAvailability {
  if (!supportsImages(schema, schemaVersion)) return { enabled: false, reason: t.disabledSchema };
  if (!editable) return { enabled: false, reason: t.disabledReadOnly };
  if (!hasWork) return { enabled: false, reason: t.disabledNoWork };
  return { enabled: true };
}

export const imageViewKey = new PluginKey("ductura-image-view");

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function drawImage(initial: PmNode, load: () => LoadAttachment | undefined): NodeView {
  let node = initial;
  const dom = document.createElement("figure");
  dom.setAttribute("data-image", "");
  dom.contentEditable = "false";
  const caption = document.createElement("figcaption");
  const picture = document.createElement("img");
  picture.hidden = true;
  const status = document.createElement("p");
  status.setAttribute("data-image-status", "");
  const source = document.createElement("small");
  dom.append(caption, picture, status, source);

  let url: string | null = null;
  let shown: string | null = null;
  let run = 0;
  const release = () => { if (url) { URL.revokeObjectURL(url); url = null; } picture.removeAttribute("src"); picture.hidden = true; };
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
      release();
      url = URL.createObjectURL(new Blob([read.bytes as BlobPart], { type: read.mediaType }));
      picture.src = url;
      picture.hidden = false;
      say("", false);
    } else if (read.kind === "ready") say(t.unavailable, true);
    else say(t[read.kind], true);
  };
  const paint = () => {
    const title = text(node.attrs.title);
    const credit = text(node.attrs.source);
    caption.textContent = title === "" ? "" : t.figureTitle(title);
    caption.hidden = title === "";
    source.textContent = credit === "" ? "" : t.source(credit);
    source.hidden = credit === "";
    picture.alt = title === "" ? t.altFallback : title;
    const id = text(node.attrs.attachmentId);
    const sha = text(node.attrs.attachmentSha256);
    const width = Number(node.attrs.widthPercent);
    picture.style.maxWidth = Number.isFinite(width) ? `${width}%` : "100%";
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
  return new Plugin({ key: imageViewKey, props: { nodeViews: { image: (node) => drawImage(node, load) } } });
}
