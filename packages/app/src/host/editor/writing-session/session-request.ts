// ED-CIJELI owner decision 10: the palette ("Sesija pisanja") asks the footer to open its goal dialog, or, with a
// session running, to end it. The footer owns the state; the palette only sends this request.
export const WRITING_SESSION_EVENT = "ductura:writing-session";

export type WritingSessionRequest = "start" | "end";

export function requestWritingSession(kind: WritingSessionRequest, target: EventTarget = globalThis.window): void {
  target.dispatchEvent(new CustomEvent(WRITING_SESSION_EVENT, { detail: kind }));
}

// EF-168: keep the teacher's words out of window events and saved session records.
// Only the session mounted for the very same editor can take a task.
export type SessionTask = { readonly id: string; readonly text: string };
type TaskSlot = { readonly offer: (task: SessionTask) => void } | { readonly activeId: string | null };
const slots = new WeakMap<object, TaskSlot>();
const listeners = new Set<() => void>();

export function watchSessionTasks(update: () => void) {
  listeners.add(update);
  return () => { listeners.delete(update); };
}

export function sessionTaskSlot(editor: object | null) {
  return editor ? slots.get(editor) : undefined;
}

export function registerSessionTasks(editor: object, slot: TaskSlot) {
  slots.set(editor, slot);
  listeners.forEach(update => update());
  return () => {
    if (slots.get(editor) !== slot) return;
    slots.delete(editor);
    listeners.forEach(update => update());
  };
}
