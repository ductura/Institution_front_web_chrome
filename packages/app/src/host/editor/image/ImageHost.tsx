"use client";

// F4-PM2-R05: umetanje slike u studentskom editoru. Odabir datoteke (skriveni <input type="file">, otvara ga stavka
// „Slika…” u izborniku Umetni), prijenos kroz `uploadImage` + `postViaApi`, umetanje čvora s `attachmentId` i
// `attachmentSha256`, prikaz bajtova kroz `readAttachment`. Odbijanje ili mrežna greška javljaju se u regiji
// `role="alert"`; dokument se tada ne mijenja.
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { readAttachment } from "../../../../../../src/client/work-attachments.ts";
import { ACCEPTED_TYPES, type UploadFailure } from "../../../../../../src/components/editor/rich/table-image/attachment.ts";
import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr.ts";
import { ImageDialog } from "./ImageDialog";
import { imageAvailability, imageViewKey, imageViewPlugin, supportsImages, type ImageAvailability } from "./image-view.ts";
import { ImagePlacement } from "./ImagePlacement";
import { imageHostHr as t } from "./messages.hr.ts";
import { uploadWorkImage } from "./upload-work-image";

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

  const open = useCallback(() => {
    if (!available.current || !picker.current) return false;
    picker.current.click();
    return true;
  }, []);

  const [pending, setPending] = useState<File | null>(null);
  const takesAlt = live && !!editor.schema.nodes.image?.spec.attrs && "alt" in editor.schema.nodes.image.spec.attrs;

  const upload = async (file: File, fields: { title: string; alt: string }) => {
    if (!editor || assignmentId === null) return;
    setMessage({ text: t.uploading, alert: false });
    const result = await uploadWorkImage(call(), assignmentId, file);
    if (!result.ok) { setMessage({ text: tableImageMessages.failed[result.reason satisfies UploadFailure], alert: true }); return; }
    if (editor.isDestroyed) return;
    const inserted = editor.chain().focus().insertImage({
      attachmentId: result.value.attachmentId, attachmentSha256: result.value.attachmentSha256,
      ...(fields.title !== "" ? { title: fields.title } : {}), ...(fields.alt !== "" ? { alt: fields.alt } : {}),
    }).run();
    setMessage(inserted ? { text: t.uploaded, alert: false } : { text: t.insertRefused, alert: true });
  };
  // As in the sample paper: an acceptable picture opens "Umetni sliku" (caption, alternative text); a refused one goes straight to the upload's refusal message.
  const onFile = async (file: File | undefined) => {
    if (!file || !editor || assignmentId === null) return;
    if ((ACCEPTED_TYPES as readonly string[]).includes(file.type)) { setPending(file); return; }
    await upload(file, { title: "", alt: "" });
  };

  const ui = (
    <>
      {editor && supported && <ImagePlacement editor={editor} />}
      <input ref={picker} type="file" hidden tabIndex={-1} accept={ACCEPTED_TYPES.join(",")} aria-label={t.pickerLabel} data-image-picker=""
        onChange={(e) => { const input = e.currentTarget; const file = input.files?.[0]; input.value = ""; void onFile(file); }} />
      <span data-image-message="" role={message?.alert ? "alert" : "status"} aria-live={message?.alert ? "assertive" : "polite"}>{message?.text ?? ""}</span>
      {pending ? <ImageDialog file={pending} withAlt={takesAlt} onClose={() => setPending(null)}
        onInsert={(fields) => { const file = pending; setPending(null); void upload(file, fields); }} /> : null}
    </>
  );
  return { availability, open, ui };
}
