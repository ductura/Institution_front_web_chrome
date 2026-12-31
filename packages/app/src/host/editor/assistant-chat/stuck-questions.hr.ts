export const stuckQuestionsHr = {
  title: "Zapao sam",
  small: "Pitanja za sljedeći korak",
  note: "Odgovorite za sebe. Pitanja su unaprijed pripremljena. Tekst rada i odgovori ne šalju se pomoćniku.",
  topics: {
    proofreading: {
      label: "Lektura",
      questions: [
        "Na kojem ste mjestu morali zastati dok ste čitali rečenicu naglas?",
        "Koja riječ ondje može imati dva značenja?",
        "Kako biste provjerili da nakon izmjene rečenica i dalje govori isto?",
      ],
    },
    formatting: {
      label: "Oblikovanje",
      questions: [
        "Koje pravilo iz uputa vrijedi za dio koji uređujete?",
        "Po čemu se njegov izgled razlikuje od drugog dijela iste vrste?",
        "Kako ćete u pretpregledu provjeriti primjenjuje li se pravilo dosljedno?",
      ],
    },
    literature_search: {
      label: "Traženje literature",
      questions: [
        "Za koju vam tvrdnju nedostaje izvor?",
        "Koja dva ključna pojma iz te tvrdnje možete potražiti u katalogu?",
        "Kako biste pronašli istraživanje koje dovodi tu tvrdnju u pitanje?",
      ],
    },
    translation: {
      label: "Prijevod",
      questions: [
        "Koji izraz u izvorniku nosi glavno značenje?",
        "Kako se taj izraz upotrebljava u stručnom tekstu na ciljnom jeziku?",
        "Što se mijenja u značenju kad svoj prijevod prevedete natrag?",
      ],
    },
    summary: {
      label: "Sažimanje",
      questions: [
        "Na koje pitanje odgovara tekst koji sažimate?",
        "Koji je nalaz nužan da čitatelj razumije odgovor?",
        "Koje ograničenje morate zadržati da sažetak ne preuveliča nalaz?",
      ],
    },
  },
} as const;
