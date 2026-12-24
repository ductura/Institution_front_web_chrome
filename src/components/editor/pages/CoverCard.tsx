"use client";

/**
 * F4-PM1-R12B (PM1-93, PM2-45, paritet-editor-2 B94): the cover's data in the
 * work panel of the student editor. On a v4 work "Podaci za naslovnicu" opens
 * CoverDialog, and what it saves is set on the sheet (`applyCover`), so the
 * capture writes it as a `coverSet` step and the evidence path sends it like
 * any other change. A v1 or v3 work cannot keep a cover: the card says so and
 * the button stays off. A submitted work or a signed-out sheet changes nothing.
 * The editor-bound part is `CoverCardMount` (cover-card-mount.ts).
 */
import { Button, Card, KeyValueList } from "@ductura/ui";

import { pagesMessages as t } from "./messages.hr";

/**
 * What a v4 work keeps of the cover (contract v4 §7; `CoverV4` of the document
 * model). Declared here so the catalogue renders the card without the editor.
 */
export type KeptCover = { readonly study?: string; readonly place?: string; readonly date?: string };

export type CoverCardState = "loading" | "older" | "readOnly" | "open";

/**
 * What the card offers: nothing yet while the sheet opens, a cover only on a
 * confirmed v4 sheet, changed only while the sheet is editable.
 */
export function coverCardState(input: { schemaVersion?: number; sheet: { hasCover: boolean; editable: boolean } | null; readOnly: boolean }): CoverCardState {
  if (input.sheet === null) return "loading";
  if ((input.schemaVersion !== 4 && input.schemaVersion !== 5) || !input.sheet.hasCover) return "older";
  return input.readOnly || !input.sheet.editable ? "readOnly" : "open";
}

export type CoverCardProps = { state: CoverCardState; cover: KeptCover | null; onEdit: () => void };

/** The card itself, from what the sheet holds; the catalogue renders it in each state. */
export function CoverCard({ state, cover, onEdit }: CoverCardProps) {
  return (
    <Card title={t.coverCard} level={2} busy={state === "loading"}>
      {state === "loading" ? null
        : state === "older" ? <p>{t.coverOlder}</p>
        : cover === null ? <p>{t.coverNone}</p>
        : <KeyValueList items={[
          { id: "study", label: t.coverStudy, value: cover.study ?? "" },
          { id: "place", label: t.coverPlace, value: cover.place ?? "" },
          { id: "date", label: t.coverDate, value: cover.date ?? t.coverDateNow },
        ].filter((row) => row.value !== "")} />}
      {state === "readOnly" && <p>{t.coverReadOnly}</p>}
      <Button tone="quiet" disabled={state !== "open"} onClick={onEdit}>{t.coverEdit}</Button>
    </Card>
  );
}
