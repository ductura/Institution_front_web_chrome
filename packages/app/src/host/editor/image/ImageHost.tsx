"use client";

// F4-PM2-R05: umetanje slike u studentskom editoru. Odabir datoteke (skriveni <input type="file">, otvara ga stavka
// „Slika…” u izborniku Umetni), prijenos kroz `uploadImage` + `postViaApi`, umetanje čvora s `attachmentId` i
// `attachmentSha256`, prikaz bajtova kroz `readAttachment`. Odbijanje ili mrežna greška javljaju se u regiji
// `role="alert"`; dokument se tada ne mijenja.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { fittingAttrs } from "../../../../../editor-core/src/editor/interop-v4";
import { readAttachment, readAttachmentUsage } from "../../../../../../src/client/work-attachments.ts";
import { ACCEPTED_TYPES, type Ready, type UploadFailure } from "../../../../../../src/components/editor/rich/table-image/attachment.ts";
import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr.ts";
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
  const picker = useRef<HTMLInputElement | null>(null);
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const client = useRef<ImageApi | null>(null);
  const call = () => (client.current ??= makeApi());
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !supported) return;
    editor.registerPlugin(imageViewPlugin(() => (id) => readAttachment(call(), id)));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(imageViewKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, supported]);

  /** The picture the next picked file replaces; null when the file is inserted. */
  const replacing = useRef<NodeSelection | null>(null);
  const open = useCallback(() => {
    replacing.current = null;
    if (!available.current || !picker.current) return false;
    picker.current.click();
    return true;
  }, []);

  const [pending, setPending] = useState<File | null>(null);

  const upload = async (file: File, title: string, ready?: Ready) => {
    if (!editor || assignmentId === null) return;
    setMessage({ text: t.uploading, alert: false });
    const result = await (ready ? sendWorkImage(call(), assignmentId, ready) : uploadWorkImage(call(), assignmentId, file));
    if (!result.ok) { setMessage({ text: tableImageMessages.failed[result.reason satisfies UploadFailure], alert: true }); return; }
    if (editor.isDestroyed) return;
    const inserted = editor.chain().focus().insertImage({
      attachmentId: result.value.attachmentId, attachmentSha256: result.value.attachmentSha256,
      ...(title !== "" ? { title } : {}),
    }).run();
    setMessage(inserted ? { text: t.uploaded, alert: false } : { text: t.insertRefused, alert: true });
  };
  const replaceWith = async (file: File, old: NodeSelection) => {
    if (!editor || assignmentId === null) return;
    setMessage({ text: t.uploading, alert: false });
    const result = await uploadWorkImage(call(), assignmentId, file);
    if (!result.ok) { setMessage({ text: tableImageMessages.failed[result.reason satisfies UploadFailure], alert: true }); return; }
    if (editor.isDestroyed || !editor.isEditable) return;
    // The text may have moved the picture while it was uploading; the node itself says which one it is.
    let at: number | null = null;
    editor.state.doc.descendants((node, pos) => { if (node === old.node) at = pos; return at === null; });
    if (at === null) { setMessage({ text: t.changed, alert: true }); return; }
    // The caption, source, side and width stay; the crop and the alternative text belonged to the old picture.
    const tr = closeHistory(editor.state.tr);
    tr.setNodeMarkup(at, undefined, fittingAttrs({
      ...old.node.attrs, attachmentId: result.value.attachmentId, attachmentSha256: result.value.attachmentSha256,
      crop: null, ...("alt" in old.node.attrs ? { alt: null } : {}),
    }));
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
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
    if ((ACCEPTED_TYPES as readonly string[]).includes(file.type)) { setPending(file); return; }
    await upload(file, "");
  };

  const ui = (
    <>
      {editor && supported && <ImagePlacement editor={editor} workId={assignmentId ?? ""} version={schemaVersion}
        onReplace={assignmentId === null ? undefined : replace} />}
      <input ref={picker} type="file" hidden tabIndex={-1} accept={ACCEPTED_TYPES.join(",")} aria-label={t.pickerLabel} data-image-picker=""
        onChange={(e) => { const input = e.currentTarget; const file = input.files?.[0]; input.value = ""; void onFile(file); }} />
      <span data-image-message="" role={message?.alert ? "alert" : "status"} aria-live={message?.alert ? "assertive" : "polite"}>{message?.text ?? ""}</span>
      {pending ? <ImageDialog file={pending} onClose={() => setPending(null)}
        space={editor && assignmentId !== null ? { read: () => readAttachmentUsage(call(), assignmentId), held: () => heldPictures(editor) } : undefined}
        onInsert={(title, ready) => { const file = pending; setPending(null); void upload(file, title, ready); }} /> : null}
    </>
  );
  return { availability, open, ui };
}
