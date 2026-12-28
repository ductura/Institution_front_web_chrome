import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { imageFileSource } from "../../../../../editor-core/src/editor/image-file-source";
import { checkFile } from "../../../../../../src/components/editor/rich/table-image/attachment";
import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr";
import { imageHostHr as t } from "./messages.hr";

export type ImageIngress = {
  file: File;
  target: TextSelection;
  current: () => boolean;
  mounted: () => boolean;
  record: NonNullable<ReturnType<typeof imageFileSource>>;
};

export function listenForImages(editor: Editor, offer: (image: ImageIngress) => void, refuse: (message: string) => void) {
  const { dom } = editor.view;
  let live = true;
  const receive = (event: ClipboardEvent | DragEvent) => {
    if (event.defaultPrevented || !event.isTrusted || !editor.isEditable || editor.isDestroyed) return;
    if (event.target instanceof Element && event.target.closest("input,textarea,[data-atom=table],[contenteditable=false]")) return;
    const data = "clipboardData" in event ? event.clipboardData : event.dataTransfer;
    if (!data?.files.length || data.getData("text/html") || data.getData("text/plain") || data.getData("text/rtf")) return;
    const file = data.files[0]!;
    if (!file.type.startsWith("image/") && !Array.from(data.files).some(f => f.type.startsWith("image/"))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (data.files.length !== 1) return refuse(t.oneImage);
    const issue = checkFile(file);
    if (issue) return refuse(tableImageMessages.failed[issue]);
    const record = imageFileSource(event, file);
    if (!record) return refuse(t.changed);
    const { doc, selection } = editor.state;
    // A drop belongs under the pointer. A paste beside a selection must not erase the selected text.
    const pos = "clipboardData" in event ? selection.to
      : editor.view.posAtCoords({ top: event.clientY, left: event.clientX })?.pos;
    if (pos == null) return refuse(t.place);
    const point = doc.resolve(pos);
    if (!point.parent.isTextblock || point.parent.type.spec.code || point.depth !== 1) return refuse(t.place);
    offer({ file, record, mounted: () => live, target: TextSelection.create(doc, pos),
      current: () => live && !editor.isDestroyed && editor.isEditable &&
        editor.state.doc === doc && editor.state.selection.eq(selection) });
  };
  const drag = (event: DragEvent) => {
    if (editor.isEditable && Array.from(event.dataTransfer?.items ?? []).some(item => item.kind === "file" && item.type.startsWith("image/"))) {
      event.preventDefault();
      event.dataTransfer!.dropEffect = "copy";
    }
  };
  dom.addEventListener("paste", receive, true);
  dom.addEventListener("drop", receive, true);
  dom.addEventListener("dragover", drag, true);
  return () => {
    live = false;
    dom.removeEventListener("paste", receive, true);
    dom.removeEventListener("drop", receive, true);
    dom.removeEventListener("dragover", drag, true);
  };
}
