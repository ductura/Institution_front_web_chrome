// "Moja prava" (NF-7 OA-5): a static help page for the student. It adds no function; it says whom to ask. The text waits for
// the legal review (the page says so) and judges no one.
export const myRightsMessages = {
  title: "Moja prava",
  lead: "Što možete tražiti u vezi s podacima koje Ductura čuva o vama i kome se javiti.",
  pendingReview: "Ova uputa čeka pravni pregled.",
  sections: [
    {
      id: "uvid",
      heading: "Uvid u podatke",
      text: "Možete zatražiti uvid u podatke koje Ductura čuva o vama. Zahtjev podnosite referadi svog fakulteta.",
    },
    {
      id: "izvoz",
      heading: "Izvoz podataka",
      text: "Možete zatražiti izvoz svojih podataka. Izvoz pokreće administrator fakulteta nakon vašeg zahtjeva referadi, a vi dobivate poveznicu za jednokratno preuzimanje.",
    },
    {
      id: "ispravak",
      heading: "Ispravak i brisanje",
      text: "Za ispravak ili brisanje osobnih podataka obratite se referadi svog fakulteta.",
      details: [
        {
          heading: "Zahtjev za brisanje računa",
          text: "Referadi navedite da tražite brisanje računa u Ducturi. Zatražite popis podataka koje fakultet može izbrisati i onih koje mora čuvati, uz razlog i rok čuvanja. Sam zahtjev ne briše račun ni radove.",
        },
        {
          heading: "Koš za nacrte",
          text: "U rubrici „Moji radovi” otvorite „Brisanje radova”. Vlastiti nacrt za koji još niste pokrenuli predaju možete premjestiti u koš. Za vraćanje imate 30 dana od premještanja. Istek tog roka ne potvrđuje da je nacrt trajno izbrisan.",
        },
        {
          heading: "Predani radovi",
          text: "Za svoj predani rad u rubrici „Brisanje radova” odaberite „Zatraži brisanje”. Ustanova može odobriti ili odbiti zahtjev. Odobrenje ne znači da je rad već izbrisan. Koš i zahtjev za brisanje rada nisu dostupni za timske radove.",
        },
      ],
    },
    {
      id: "trajanje",
      heading: "Čuvanje podataka i rokovi",
      text: "Za predani rad vrijede pravila čuvanja ustanove i nakon brisanja računa. Ako za neke podatke vrijedi zakonska obveza čuvanja ili pravno zadržavanje, fakultet ih mora čuvati dok ta obveza ili zadržavanje traje. Za rok čuvanja konkretnog rada i rok odgovora na zahtjev pitajte referadu.",
    },
  ],
  contact: "Ako ne znate kome se javiti, obratite se referadi fakulteta na kojem studirate.",
} as const;
