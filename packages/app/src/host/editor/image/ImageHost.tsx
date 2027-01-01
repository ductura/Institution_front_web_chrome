"use client";

// F4-PM2-R05: umetanje slike u studentskom editoru. Odabir datoteke (skriveni <input type="file">, otvara ga stavka
// „Slika…” u izborniku Umetni), prijenos kroz `uploadImage` + `postViaApi`, umetanje čvora s `attachmentId` i
// `attachmentSha256`, prikaz bajtova kroz `readAttachment`. Odbijanje ili mrežna greška javljaju se u regiji
// `role="alert"`; dokument se tada ne mijenja.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection } from "@tiptap/pm/state";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { fittingAttrs } from "../../../../../editor-core/src/editor/interop-v4";
import { readAttachment, readAttachmentUsage } from "../../../../../../src/client/work-attachments.ts";
import { ACCEPTED_TYPES, type Ready, type UploadFailure } from "../../../../../../src/components/editor/rich/table-image/attachment.ts";
import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr.ts";
import { captionAndSource } from "./caption-source";
import { listenForImages, type ImageIngress } from "./image-ingress";
import { imageGroupsPlugin } from "../../../../../editor-core/src/editor/image-groups";
import { ImageDialog } from "./ImageDialog";
import { imageAvailability, imageViewKey, imageViewPlugin, supportsImages, type ImageAvailability } from "./image-view.ts";
import { ImagePlacement } from "./ImagePlacement";
import { imageHostHr as t } from "./messages.hr.ts";
import { heldPictures } from "./held-pictures";
import { sendWorkImage, uploadWorkImage } from "./upload-work-image";

export type ImageApi = ReturnType<typeof createApi>;
export type ImageHostApi = {
  availability: ImageAvailability;
  /** Otvara odabir datoteke; false kad je stavka isključena. */
  open: () => boolean;
  /** Skriveni odabir datoteke i regija s porukom; ide u izgled alatne trake. */
  ui: ReactNode;
};

type Message = { text: string; alert: boolean } | null;

export function useImageHost(editor: Editor | null, schemaVersion: number | undefined, assignmentId: string | null, makeApi: () => ImageApi = createApi): ImageHostApi {
  const live = !!editor && !editor.isDestroyed;
  const availability: ImageAvailability = live ? imageAvailability(editor.schema, schemaVersion, editor.isEditable, assignmentId !== null) : { enabled: false, reason: "" };
  const supported = live && supportsImages(editor.schema, schemaVersion);
  const allowAlt = schemaVersion === 5 && live && !!editor.schema.nodes.image?.spec.attrs?.alt;
  const picker = useRef<HTMLInputElement | null>(null);
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const client = useRef<ImageApi | null>(null);
  const call = () => (client.current ??= makeApi());
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !supported) return;
    editor.registerPlugin(imageViewPlugin(() => (id) => readAttachment(call(), id)));
    const groups = imageGroupsPlugin();
    if (schemaVersion === 5) editor.registerPlugin(groups);
    return () => {
      if (editor.isDestroyed) return;
      editor.unregisterPlugin(imageViewKey);
      if (schemaVersion === 5) editor.unregisterPlugin(groups.spec.key!);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, supported, schemaVersion]);

  /** The picture the next picked file replaces; null when the file is inserted. */
  const replacing = useRef<NodeSelection | null>(null);
  const open = useCallback(() => {
    replacing.current = null;
    if (!available.current || !picker.current) return false;
    picker.current.click();
    return true;
  }, []);

  const [pending, setPending] = useState<{ file: File; ingress?: ImageIngress } | null>(null);
  useLayoutEffect(() => {
    setPending(null);
    setMessage(null);
    if (!editor || !supported || assignmentId === null) return;
    return listenForImages(editor, (ingress) => {
      setMessage(null);
      setPending({ file: ingress.file, ingress });
    }, (text) => setMessage({ text, alert: true }));
  }, [editor, supported, assignmentId, schemaVersion]);

  const upload = async (file: File, title: string, ready?: Ready, alt?: string, ingress?: ImageIngress) => {
    if (!editor || assignmentId === null) return;
    if (ingress && !ingress.mounted()) return;
    if (ingress && !ingress.current()) { setMessage({ text: t.changed, alert: true }); return; }
    setMessage({ text: t.uploading, alert: false });
    const result = await (ready ? sendWorkImage(call(), assignmentId, ready) : uploadWorkImage(call(), assignmentId, file));
    if (ingress && !ingress.mounted()) return;
    if (ingress && !ingress.current()) { setMessage({ text: t.changed, alert: true }); return; }
    if (!result.ok) { setMessage({ text: tableImageMessages.failed[result.reason satisfies UploadFailure], alert: true }); return; }
    if (editor.isDestroyed) return;
    if (!editor.isEditable) { setMessage({ text: t.disabledReadOnly, alert: true }); return; }
    const { attachmentId, attachmentSha256 } = result.value;
    const before = editor.state.doc;
    let failure: string = t.insertRefused;
    const inserted = editor.chain().focus().command(({ commands, tr }) => {
      // A false command result alone does not stop Tiptap from dispatching the chain.
      const abort = (reason: string) => {
        failure = reason;
        tr.setMeta("preventDispatch", true);
        return false;
      };
      if (ingress) closeHistory(tr).setSelection(ingress.target);
      const firstStep = tr.steps.length;
      const caption = captionAndSource(title);
      if (!commands.insertImage({ attachmentId, attachmentSha256, ...(caption.title ? { title: caption.title } : {}), ...(caption.source ? { source: caption.source } : {}) })) return abort(t.insertRefused);
      // The shared insertion validates v4 fields. Set the v5 description in the same transaction,
      // only on the newly inserted image, even if the attachment already appears elsewhere.
      if (ingress || (allowAlt && alt)) {
        // A block inserted at the end of a paragraph can start beyond the old caret.
        // Look only at content introduced by the insertion steps, mapped to the finished document.
        let imagePos: number | undefined;
        tr.mapping.maps.forEach((map, index) => {
          if (index < firstStep) return;
          const later = tr.mapping.slice(index + 1);
          map.forEach((_oldStart, _oldEnd, from, to) => {
            const start = later.map(from, 1), end = later.map(to, -1);
            if (start >= end) return;
            tr.doc.nodesBetween(start, end, (node, pos) => {
              if (node.type.name === "image" && node.attrs.attachmentId === attachmentId) imagePos = pos;
            });
          });
        });
        if (imagePos === undefined) return abort(ingress ? t.insertRefused : t.altRefused);
        if (ingress && !ingress.record(tr, imagePos, attachmentId)) return abort(t.insertRefused);
        if (allowAlt && alt) tr.setNodeMarkup(imagePos, undefined, { ...tr.doc.nodeAt(imagePos)!.attrs, alt });
      }
      return true;
    }).run();
    // A successful command can still be refused by a transaction filter.
    if (editor.isDestroyed) return;
    setMessage(inserted && editor.state.doc !== before
      ? { text: t.uploaded, alert: false }
      : { text: failure, alert: true });
  };
  const replaceWith = async (file: File, old: NodeSelection) => {
    if (!editor || assignmentId === null) return;
    setMessage({ text: t.uploading, alert: false });
    const result = await uploadWorkImage(call(), assignmentId, file);
    if (!result.ok) { setMessage({ text: tableImageMessages.failed[result.reason satisfies UploadFailure], alert: true }); return; }
    if (editor.isDestroyed) return;
    if (!editor.isEditable) { setMessage({ text: t.disabledReadOnly, alert: true }); return; }
    // The text may have moved the picture while it was uploading; the node itself says which one it is.
    let at: number | null = null;
    editor.state.doc.descendants((node, pos) => { if (node === old.node) at = pos; return at === null; });
    if (at === null) { setMessage({ text: t.changed, alert: true }); return; }
    // The caption, source, side and width stay; the crop, the alternative text, the scale and the marks belonged to the old picture.
    const tr = closeHistory(editor.state.tr);
    tr.setNodeMarkup(at, undefined, fittingAttrs({
      ...old.node.attrs, attachmentId: result.value.attachmentId, attachmentSha256: result.value.attachmentSha256,
      crop: null, ...("alt" in old.node.attrs ? { alt: null, scale: null, annotations: null } : {}),
    }));
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
    if (editor.isDestroyed) return;
    const doc = editor.state.doc;
    const applied = at < doc.content.size ? doc.nodeAt(at) : null;
    if (doc === tr.before || applied?.type.name !== "image" ||
        applied.attrs.attachmentId !== result.value.attachmentId ||
        applied.attrs.attachmentSha256 !== result.value.attachmentSha256) {
      setMessage({ text: t.changed, alert: true });
      return;
    }
    setMessage({ text: t.replaced, alert: false });
  };
  const replace = (selection: NodeSelection) => {
    if (!picker.current) return;
    replacing.current = selection;
    picker.current.click();
  };

  // As in the sample paper: an acceptable picture opens "Umetni sliku" (caption); a refused one goes straight to the upload's refusal message.
  const onFile = async (file: File | undefined) => {
    const old = replacing.current;
    replacing.current = null;
    if (!file || !editor || assignmentId === null) return;
    if (old) { await replaceWith(file, old); return; }
    if ((ACCEPTED_TYPES as readonly string[]).includes(file.type)) { setPending({ file }); return; }
    await upload(file, "");
  };

  const ui = (
    <>
      {editor && supported && <ImagePlacement editor={editor} workId={assignmentId ?? ""} version={schemaVersion}
        onReplace={assignmentId === null ? undefined : replace} />}
      <input ref={picker} type="file" hidden tabIndex={-1} accept={ACCEPTED_TYPES.join(",")} aria-label={t.pickerLabel} data-image-picker=""
        onChange={(e) => { const input = e.currentTarget; const file = input.files?.[0]; input.value = ""; void onFile(file); }} />
      <span data-image-message="" role={message?.alert ? "alert" : "status"} aria-live={message?.alert ? "assertive" : "polite"}>{message?.text ?? ""}</span>
      {pending ? <ImageDialog file={pending.file} allowAlt={allowAlt} onClose={() => setPending(null)}
        space={editor && assignmentId !== null ? { read: () => readAttachmentUsage(call(), assignmentId), held: () => heldPictures(editor) } : undefined}
        onInsert={(title, ready, alt) => { setPending(null); void upload(pending.file, title, ready, alt, pending.ingress); }} /> : null}
    </>
  );
  return { availability, open, ui };
}
