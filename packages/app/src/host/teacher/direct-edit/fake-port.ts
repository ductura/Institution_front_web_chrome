// In-memory stand-in for the suggestion routes, shared by the tests of the teacher's direct edits
// (ARH-E6). Like the server it keeps every sent edit and does not check the direct-edit setting.
import type { TextAnchor } from "@/domain/collaboration";
import { fakeDirectEditPort } from "../../student/direct-edit-setting/fake-port";
import type { SentEdit, TeacherEdit, TeacherEditPort } from "./model";

export const ANCHOR: TextAnchor = {
  nodeId: "11111111-1111-4111-8111-111111111111" as TextAnchor["nodeId"],
  quote: "ogledni dio", prefix: "Ovo je ", suffix: " teksta.", startHint: 7, endHint: 18,
};

export const edit = (text: string, anchor: TextAnchor = ANCHOR): TeacherEdit => ({ anchor, text });

export const sentEdit = (id: string, text: string, over: Partial<SentEdit> = {}): SentEdit =>
  ({ id, anchor: ANCHOR, text, state: "pending", own: true, ...over });

export type FakeTeacherEditPort = TeacherEditPort & { readonly rows: SentEdit[]; readonly submits: TeacherEdit[] };

export function fakeTeacherEditPort(enabled: boolean, rows: SentEdit[] = []): FakeTeacherEditPort {
  const submits: TeacherEdit[] = [];
  return {
    ...fakeDirectEditPort(enabled),
    rows,
    submits,
    list: async () => ({ kind: "ready", rows: [...rows] }),
    submitEdit: async (_id, next) => {
      submits.push(next);
      const id = `s${rows.length + 1}`;
      rows.push(sentEdit(id, next.text, { anchor: next.anchor }));
      return { kind: "sent", id };
    },
  };
}
