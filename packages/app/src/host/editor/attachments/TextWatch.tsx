"use client";

import { useEffect } from "react";

import { useLocalSaveRead, useLocalUnconfirmed } from "@/components/editor/LocalDocument";

/**
 * GR-85: tells the card whether the server has yet to confirm the text, so the
 * text goes before the attachment. An untouched work that was just loaded is
 * confirmed; a tab that does not write the work has nothing to wait for.
 */
export function TextWatch({ onChange }: { onChange: (unsent: boolean) => void }) {
  const { phase } = useLocalSaveRead();
  const { unconfirmed } = useLocalUnconfirmed();
  const unsent = phase === "ready" && unconfirmed;
  useEffect(() => { onChange(unsent); }, [unsent, onChange]);
  return null;
}
