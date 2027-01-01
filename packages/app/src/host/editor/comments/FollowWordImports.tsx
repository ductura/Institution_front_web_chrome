import { useEffect } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { followWordImports } from "./word-comments-store";

/** Renders nothing. Mounted with the editor, since the comments panel is not in every layout. */
export function FollowWordImports({ documentId }: { documentId: string }) {
  const editor = useLocalEditor();
  useEffect(() => editor ? followWordImports(documentId, editor) : undefined, [editor, documentId]);
  return null;
}
