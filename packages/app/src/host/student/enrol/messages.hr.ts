// WEB-2104 (E-5, E-6): the texts of the prototype (INVENTAR-student.md E-5/E-6)
// that the shared catalogue does not carry; everything else is read from it.
export const enrolText = {
  cardTitle: "Upis kodom",
  // STU-UPIS-GRESKE: the field's example, the same as on the home page's code form.
  codePlaceholder: "KOD-KOLEGIJA",
  sendingStatus: "Upisivanje u kolegij…",
  alreadyEnrolled: "Već ste upisani u ovaj kolegij.",
  openAssignment: "Otvori zadatak",
  noAssignment: "Upisani ste u kolegij, ali u njemu zasad nema otvorenog zadatka. Kad ga nastavnik objavi, vratite se na ovu stranicu.",
  another: "Upiši drugi kolegij",
  // STE-UPS-1: the confirmation before the enrolment names the course.
  confirmTitle: "Provjerite kolegij",
  confirmQuestion: "Upisujete kolegij {course}. Je li to taj kolegij?",
  confirmYes: "Da, upiši me",
  confirmNo: "Ne, vrati me",
  hint: "Upišite kod ili zalijepite poveznicu iz QR koda. Razmaci, crtice i velika ili mala slova nisu bitni.",
};

export const noticeText = {
  ruleByTeacher: "Pravilo je postavio nastavnik kolegija.",
  // AI-RAZINA-OBAVIJEST-IME: the notice names the version's tool rule itself, not only its purposes; words as the editor's
  // "Pravila za ovaj zadatak" card (editor/assistant-rules), so the student reads the same rule before and while writing.
  level: {
    prohibited: "Razina: alati nisu dopušteni.",
    partially_allowed: "Razina: alati su djelomično dopušteni.",
    encouraged: "Razina: alati su dopušteni.",
  },
  ruleByMentor: "Pravilo je postavio {mentor}.",
  course: "Kolegij: {course}.",
  differsFromFaculty: "Razlikuje se od pravila fakulteta.",
  // FAK-10 (D-340, 1a): the page names no faculty's rule until that faculty's own text is on record.
  facultyRuleNotEntered: "Za Vaš fakultet ovdje nije upisan tekst pravila o uporabi umjetne inteligencije. Vrijedi ono što odredi nastavnik.",
  eyebrow: "Prije pisanja",
  heroBefore: "Prije prve",
  heroAccent: "rečenice",
};

// F4-STU-R11 (P-16, INVENTAR-student E-6c): the table of what changed between two versions of the notice.
export const changesText = {
  caption: "Što se promijenilo (v{from} → v{to})",
  item: "Stavka",
  before: "Bilo (v{from})",
  after: "Sada (v{to})",
  due: "Rok",
  words: "Opseg riječi",
  tools: "Pravilo uporabe alata",
  reasons: "Zašto nije dopušteno",
  allowed: "Dopušteno: {purposes}.",
};

// E-5 `MSG` of the prototype: the text for the states the prototype names
// (neispravan, istekao, mreza, and previse of P-10); other refusals keep the shared
// text. A code that does not exist and an expired one keep one text on purpose:
// telling them apart would say that a code exists (P-10, E-5a).
export const enrolErrors = {
  malformed: "Kod ima od 8 do 32 slova i brojke. Provjerite ga i upišite ponovno.",
  invalidCode: "Kod ne postoji ili je istekao. Provjerite ga s nastavnikom.",
  expiredCode: "Kod ne postoji ili je istekao. Provjerite ga s nastavnikom.",
  offline: "Nema veze s poslužiteljem. Provjerite mrežu i pokušajte ponovno.",
  tooManyAttempts: "Previše pokušaja. Pričekajte malo i pokušajte ponovno ili se javite nastavniku.",
} as const;

// E-6 hero of the prototype (`hero()`): the eyebrow is the shared s.step ("Prije pisanja").
