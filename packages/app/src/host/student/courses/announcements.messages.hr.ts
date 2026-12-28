// NF-N-OBJAVA-WEB: interface text of the course announcements (the student's section and the teacher's list).
// Plain lines: no ranking, no colour for lateness or activity, no figure about time or rhythm (PRODUCT section 5).
export const announcementsText = {
  heading: "Obavijesti kolegija",
  loading: "Učitavanje obavijesti kolegija…",
  empty: "Nastavnik za ovaj kolegij još nije objavio obavijest.",
  unavailable: "Obavijesti kolegija trenutačno nisu dostupne. To ne znači da ih nema.",
  retry: "Pokušaj ponovno",
  signedOut: "Prijava je istekla. Prijavite se ponovno da vidite obavijesti.",
  denied: "Obavijesti ovog kolegija nisu vam dostupne.",
  more: "Prikaži starije obavijesti",
  missing: "Tražena obavijest više nije dostupna na ovom kolegiju.",
  whole: "Cijela obavijest",
  less: "Sažmi obavijest",
  moreBusy: "Učitavanje starijih obavijesti…",
  wholeCourse: "Cijeli kolegij",
  forGroup: (name: string): string => `Grupa ${name}`,
  forOneGroup: "Za jednu grupu",
  corrects: "Ispravak ranije obavijesti",
  postedAt: (when: string): string => `Objavljeno ${when}`,
} as const;
