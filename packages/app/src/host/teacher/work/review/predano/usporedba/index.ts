// P3 "Usporedba" (comparison of two submitted versions and the "Od zadnjeg pregleda" dialog).
// Main component: <Usporedba port documentId workHref replayHref signInHref onMarkReviewed? />
//   port           N11Port (n11Port from n11/port.ts in the app; a fake one in tests)
//   documentId     the work's document id
//   workHref       reading mode of the same work ("Otvori u radu", "Cijeli rad")
//   replayHref     separate replay mode (empty-state action)
//   signInHref     where a signed-out read goes
//   initialFrom    optional older version a link asked for (?v=); used only if it is one of the older submitted versions
//   baseline       optional revision of the teacher's last review; without it "Od zadnjeg pregleda" is pinned to the
//                  previous submitted version against the newest (no SRV read exists yet)
//   onMarkReviewed optional write "Označi pregledanim"; no SRV route yet, so the button stays hidden without it
export { default as Usporedba, UpdatesDialog, type UsporedbaProps } from "./Usporedba";
export { usporedbaMessages } from "./messages.hr";
