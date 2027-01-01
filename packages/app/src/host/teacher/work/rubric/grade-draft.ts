// OC-26: the working grade a teacher typed and did not save, kept in this tab alone so that a reload does not lose it.
// It never goes to the server: every save there is an entry of the history. Sign-out removes it (src/client/device-forget.ts).
import { deviceOwner } from "@/client/device-forget";

import { isGradeValue, type FormState, type GradeEntry } from "../../../shared/work-grade/work-grade-model";

/** What was typed, and the submission it was typed for. Whether to publish is not kept: the teacher decides that again. */
export type GradeDraft = { readonly submissionId: string; readonly form: Omit<FormState, "publish"> };

const keyOf = (documentId: string) => `ductura.work-grade-draft:${documentId}`;

function store(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function keepGradeDraft(documentId: string, current: GradeEntry | null, { submissionId, form }: GradeDraft): void {
  const { grade, reason, pointsValue, pointsMax } = form;
  try {
    store()?.setItem(keyOf(documentId), JSON.stringify({
      owner: deviceOwner(), base: current?.id ?? null, submissionId, form: { grade, reason, pointsValue, pointsMax },
    }));
  } catch {
    // The form still holds the text.
  }
}

export function dropGradeDraft(documentId: string): void {
  try {
    store()?.removeItem(keyOf(documentId));
  } catch {
    // A draft left behind is dropped on the next read, once the grade it was typed over has changed.
  }
}

/** The draft of the same person over the same recorded grade; any other one is dropped. */
export function readGradeDraft(documentId: string, current: GradeEntry | null): GradeDraft | null {
  try {
    const raw = store()?.getItem(keyOf(documentId)) ?? null;
    if (raw === null) return null;
    const { owner, base, submissionId, form } = JSON.parse(raw);
    if (owner === deviceOwner() && base === (current?.id ?? null) && typeof submissionId === "string"
      && (form.grade === null || isGradeValue(form.grade))
      && [form.reason, form.pointsValue, form.pointsMax].every((text) => typeof text === "string")) return { submissionId, form };
  } catch {
    // Not a draft this page wrote.
  }
  dropGradeDraft(documentId);
  return null;
}
