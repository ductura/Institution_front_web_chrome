// ED-PREDAJA: "Predaja rada" in the editor opens the prototype's submission dialog (Provjera, Izjava,
// Potvrda) where the page knows the work; elsewhere the entry stays the link to /rad/<id>/predaja.
// The entry asks through this event and the host that holds the dialog answers it, as the history
// dialog does (work-history-event.ts).
export const SUBMIT_DIALOG_EVENT = "ductura:submit-dialog";

/** Asks the page's submission dialog to open; false when no host took it (the link then goes on). */
export function requestSubmitDialog(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new Event(SUBMIT_DIALOG_EVENT, { cancelable: true }));
}
