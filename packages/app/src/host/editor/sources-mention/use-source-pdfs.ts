"use client";

import { useLayoutEffect, useMemo, useReducer } from "react";
import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { deviceOwner } from "@/client/device-forget";
import { dropSourcePdf, keepSourcePdf, readSourcePdf } from "@/client/source-pdf-store";

type LocalEditor = ReturnType<typeof useLocalEditor>;

function sourceIds(editor: NonNullable<LocalEditor>) {
  const sources: unknown = editor.state.doc.attrs.sources;
  const ids = new Set<string>();
  if (Array.isArray(sources)) {
    for (const source of sources) if (typeof source?.id === "string") ids.add(source.id);
  }
  return ids;
}

/**
 * The PDFs attached to the sources of this editor session. No file goes into the document or history. With `work`
 * the file is also kept on this device for the person signed in now (ED-POB-109), so it is there after reopening.
 */
export function useSourcePdfs(editor: LocalEditor, signedOut: boolean, work?: string, onNotKept?: () => void) {
  const owner = signedOut ? null : editor;
  const session = useMemo(
    () => ({ owner, person: owner ? deviceOwner() : null, files: new Map<string, File>(), active: false }), [owner]);
  const [, refresh] = useReducer((version: number) => version + 1, 0);

  useLayoutEffect(() => {
    const { owner, files } = session;
    if (!owner || owner.isDestroyed) return;
    session.active = true;
    let sources = owner.state.doc.attrs.sources;
    const reconcile = () => {
      // ProseMirror shares unchanged attributes. Typing and selection moves never scan the source list.
      const current = owner.state.doc.attrs.sources;
      if (current === sources) return;
      sources = current;
      if (!files.size) return;
      const ids = sourceIds(owner);
      const before = files.size;
      for (const id of files.keys()) if (!ids.has(id)) files.delete(id);
      if (files.size !== before) refresh();
    };
    const release = () => {
      session.active = false;
      files.clear();
    };
    const destroyed = () => {
      const wasAttached = files.size > 0;
      release();
      if (wasAttached) refresh();
    };
    owner.on("transaction", reconcile);
    owner.on("destroy", destroyed);
    return () => {
      owner.off("transaction", reconcile);
      owner.off("destroy", destroyed);
      release();
    };
  }, [session]);

  return {
    get(id: string) { return session.files.get(id); },
    attach(id: string, file: File) {
      // A filtered source transaction can return normally without adding the source.
      if (!session.active || !owner || owner.isDestroyed || !sourceIds(owner).has(id)) return;
      if (session.files.get(id) === file) return;
      session.files.set(id, file);
      refresh();
      if (work) void keepSourcePdf(session.person, work, id, file).then((kept) => { if (!kept && session.active) onNotKept?.(); });
    },
    detach(id: string) {
      if (session.files.delete(id)) refresh();
      if (work) void dropSourcePdf(session.person, work, id);
    },
    /** Brings back the file kept for this source, if there is one. */
    async restore(id: string) {
      if (!work || session.files.has(id)) return;
      const file = await readSourcePdf(session.person, work, id);
      if (!file || !session.active || !owner || owner.isDestroyed || session.files.has(id) || !sourceIds(owner).has(id)) return;
      session.files.set(id, file);
      refresh();
    },
  };
}
