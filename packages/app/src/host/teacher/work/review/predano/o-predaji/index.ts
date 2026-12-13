// P3 "O predaji" (real receipt, version list, rail card, "Preuzmi ili ispiši" and "Predani rad" dialogs).
// <PredajaCard rows when late hrefFor /> is the rail card: rows = versionRows(versions), when = formatted submit time or null,
//   late = submitted after the deadline, hrefFor(row) = link of one version (revisionHref(compareHref, row.revision)).
// Main component: <OPredaji documentId workHref compareHref replayHref port verifyHref ... />
//   documentId, workHref   the work and its reading mode ("Cijeli rad", "Čitaj")
//   compareHref            comparison mode ("Usporedi" gets ?v=<revision>)
//   replayHref             replay as its own mode (the existing replay page is untouched)
//   mentorHref?            mentor view link, shown when given
//   port                   N11Port (n11Port in the app) for the submitted versions
//   verifyHref(path)       builds the public-check link (appHref(base, path))
//   attachments?           ReactNode "Prilozi i izjava" (AiDeclarationSection and MentorAttachments, passed by the shell)
//   exportText?            text export read; "Preuzmi rad" and "Tekst rada" are hidden without it
//   current?, loadPdf?     staleness guard and test seam for the receipt PDF
export { default as OPredaji, PredajaCard, type OPredajiProps } from "./OPredaji";
export { oPredajiMessages } from "./messages.hr";
