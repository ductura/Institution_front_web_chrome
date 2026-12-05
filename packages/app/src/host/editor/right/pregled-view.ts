// ED-71 and ED-82: something outside the Pregled group asks it for one of its views: "Prikaz › Prvi
// redovi" (prototype `firstLines`) for Nacrt, a hint in the text ("Otvori pojmovnik") for Pojmovnik.
// The group is opened with requestPanel("review"); this event then picks the view inside it. The group
// may not be mounted yet when the panel opens, so the last request also waits here until it is read.

export type PregledView = "nacrt" | "upute" | "pojmovnik" | "provjere" | "oblik";

export const PREGLED_VIEW_EVENT = "ductura:pregled-view";

const VIEWS: readonly PregledView[] = ["nacrt", "upute", "pojmovnik", "provjere", "oblik"];
let pending: PregledView | null = null;

/** Asks the Pregled group of this page to show `view`, now or when it is next shown. */
export function requestPregledView(view: PregledView, target: EventTarget = document): void {
  pending = view;
  target.dispatchEvent(new CustomEvent(PREGLED_VIEW_EVENT, { detail: view }));
}

/** The view an event asks for; anything else asks for nothing. */
export function requestedPregledView(event: Event): PregledView | null {
  const detail = (event as CustomEvent<unknown>).detail;
  return VIEWS.find((view) => view === detail) ?? null;
}

/** The view asked for before the group was shown, read once. */
export function takePregledView(): PregledView | null {
  const view = pending;
  pending = null;
  return view;
}

// Prototype right.js 107: a link outside the group switches its scope chip to "Cijeli rad". Same wait-until-mounted shape as the view.
export const PREGLED_SCOPE_EVENT = "ductura:pregled-scope";
let pendingWhole = false;

/** Asks the Pregled group to take the whole work as its scope, now or when it is next shown. */
export function requestPregledWholeWork(target: EventTarget = document): void {
  pendingWhole = true;
  target.dispatchEvent(new CustomEvent(PREGLED_SCOPE_EVENT));
}

/** The whole-work request made before the group was shown, read once. */
export function takePregledWholeWork(): boolean {
  const was = pendingWhole;
  pendingWhole = false;
  return was;
}

/** The group's side: `take` is called for each whole-work request while it is mounted. */
export function onPregledWholeWork(take: () => void, target: EventTarget = document): () => void {
  const listener = () => { pendingWhole = false; take(); };
  target.addEventListener(PREGLED_SCOPE_EVENT, listener);
  return () => target.removeEventListener(PREGLED_SCOPE_EVENT, listener);
}

/** The group's side: `show` is called for each request while it is mounted. */
export function onPregledView(show: (view: PregledView) => void, target: EventTarget = document): () => void {
  const listener = (event: Event) => {
    pending = null;
    const view = requestedPregledView(event);
    if (view) show(view);
  };
  target.addEventListener(PREGLED_VIEW_EVENT, listener);
  return () => target.removeEventListener(PREGLED_VIEW_EVENT, listener);
}
