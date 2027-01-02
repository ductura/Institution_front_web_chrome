"use client";

// ED-NOV-19: says when the block quote the caret is in is longer than the limit. It changes nothing.
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { BelowBar } from "../../../../../../src/components/editor/layout-prefs/below-bar.tsx";
import { QUOTE_WORD_LIMIT, quoteWordsAtCaret } from "./quote-blocks.ts";
import { quoteBlocksHr as t } from "./quote-blocks.messages.hr.ts";

export function QuoteLengthNote({ editor }: { editor: Editor | null }) {
  const [words, setWords] = useState(0);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const read = () => setWords(quoteWordsAtCaret(editor));
    read();
    editor.on("transaction", read);
    return () => void editor.off("transaction", read);
  }, [editor]);
  if (words <= QUOTE_WORD_LIMIT) return null;
  return <BelowBar><p role="status" style={{ paddingInline: 16 }}>{t.tooLong(QUOTE_WORD_LIMIT)}</p></BelowBar>;
}
