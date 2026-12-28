// V19: the imagined committee of "Priprema za obranu". Written to the student as the rest of that window ("ti").
export const committeeHr = {
  choose: "Tko pita",
  chapters: "Po poglavljima",
  chapter: "Poglavlje: {name}",
  practice: "Pitanja zamišljenog povjerenstva služe samo za vježbu. Odgovore ne spremamo, ne šaljemo i ne ocjenjujemo.",
  members: {
    method: {
      name: "Metodolog",
      lead: "Zanima ga kako znaš to što tvrdiš.",
      questions: [
        "Zašto je baš ova metoda primjerena tvom istraživačkom pitanju?",
        "Kako su odabrani podaci, slučajevi ili ispitanici? Koga ili što ne obuhvaćaju?",
        "Kako bi netko drugi mogao ponoviti tvoj postupak?",
        "Koji nalaz najizravnije odgovara na pitanje, a koji ga samo dopunjuje?",
        "Što se iz tvojih podataka ne može zaključiti?",
      ],
    },
    topic: {
      name: "Stručnjak za temu",
      lead: "Zanima ga koliko poznaješ područje.",
      questions: [
        "Kako definiraš središnji pojam i zašto baš tako?",
        "Koji se autori o ovoj temi razilaze i čiji ti je stav bliži?",
        "Kako se tvoj nalaz slaže s ranijim istraživanjima?",
        "Što tvoj rad dodaje onome što se već znalo?",
        "Što bi sljedeće trebalo istražiti?",
      ],
    },
    reviewer: {
      name: "Recenzent",
      lead: "Traži slaba mjesta u izvođenju i zaključku.",
      questions: [
        "Odgovaraš li na pitanje koje si postavio ili postavila u uvodu?",
        "Slijedi li svaki zaključak iz onoga što rad pokazuje?",
        "Postoji li drugo objašnjenje tvojih nalaza?",
        "Na koji se izvor rad najviše oslanja i zašto mu vjeruješ?",
        "Što bi danas napravio ili napravila drukčije?",
      ],
    },
  },
  criteria: "Kriteriji zadatka",
  criterion: "Gdje rad pokazuje da ispunjava ovaj kriterij?",
  criteriaEmpty: "Za ovaj zadatak još nema kriterija.",
  signedOut: "Sesija je završila. Za prikaz kriterija ponovno se prijavi.",
  retry: "Pokušaj ponovno",
  criteriaLoading: "Učitavam kriterije zadatka.",
  criteriaUnavailable: "Kriteriji zadatka trenutačno nisu dostupni.",
} as const;
