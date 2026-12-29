// ED-OGL-5 (sample `assistPane`): the Uputa nastavnika box, the chapter box and the guidance rows of the Pomoćnik panel.
export const guidanceHr = {
  instructions: "Uputa nastavnika",
  noChapter: "Rad",
  groupText: "Pogled na tekst",
  groupWriting: "Za pisanje",
  outline: "Prve rečenice",
  seams: "Prijelazi u tekstu",
  terms: "Česti pojmovi",
  shape: "Duljina rečenica",
  holes: "Mjesta za dopunu",
  readAloud: "Čitaj naglas",
  helpWriting: "Smjernice za pisanje",
  notes: "Moje bilješke",
  defense: "Priprema za obranu",
  timer: "Vrijeme za pisanje",
  close: "Zatvori",
  noHeadings: "Rad još nema naslova poglavlja.",
} as const;

// EF-36. All names, figures and sources in the exercise are fictional.
export const practiceHr = {
  title: "Vježba na primjeru",
  intro: "Pronađite tri rečenice koje treba popraviti. Podaci i izvori služe samo za ovu vježbu. Samo vi vidite odgovore. Ne spremamo ih i ne utječu na ocjenu ni predaju.",
  heading: "Tko dolazi na zborove građana",
  sentences: [
    ["Istražujemo tko dolazi na zborove građana u jednoj zagrebačkoj četvrti.", "Ova rečenica jasno najavljuje temu."],
    ["Sudjelovanje je vrlo važno i o njemu se puno govori.", "Ova je tvrdnja neodređena."],
    ["Odaziv na zborove u cijeloj Hrvatskoj prepolovio se posljednjih godina.", "Uz taj podatak nije naveden izvor."],
    ["Na četiri zbora prebrojili smo 96 sudionika, od kojih je 11 bilo mlađe od 30 godina.", "Ovdje piše što smo prebrojili i kako."],
    ["To dokazuje da mlade lokalna politika ne zanima.", "Ovo je zaključak o interesu mladih."],
    ["Sva četiri zbora održana su radnim danom prijepodne.", "Ova rečenica navodi vrijeme održavanja."],
  ],
  steps: [
    {
      question: "Kojoj rečenici treba izvor?", target: 2,
      why: "Čitatelj treba znati tko je mjerio odaziv, gdje i kada.",
      choices: [
        ["Dodati izraz „prema procjeni”", "Još se ne zna odakle podatak dolazi."],
        ["Navesti istraživanje, područje i razdoblje", "Tako čitatelj može provjeriti podatak i njegov opseg."],
        ["Izostaviti „u cijeloj Hrvatskoj”", "Tvrdnja je uža, ali i dalje nema potvrdu."],
      ],
      answer: 1, repair: "Prema Perkoviću (2024), odaziv na zborove u pet zagrebačkih četvrti prepolovio se od 2019. do 2023.",
      tip: "Uz svaki preuzeti podatak provjerite izvor, područje i razdoblje.",
    },
    {
      question: "Koja rečenica zaključuje više nego što podaci pokazuju?", target: 4,
      why: "Zamislite protuprimjer. Studentica prati lokalnu politiku, ali prijepodne ima predavanja pa ne može doći na zbor.",
      choices: [
        ["Reći samo što brojke pokazuju", "Prebrojili smo sudionike. Nikoga nismo pitali o interesu."],
        ["Zamijeniti „dokazuje” s „jasno pokazuje”", "Tvrdnja o interesu ostala je ista."],
        ["Dodati broj održanih zborova", "Broj zborova ne otkriva što mlade zanima."],
      ],
      answer: 0, repair: "Na tim su zborovima mlađi od 30 godina bili u manjini.",
      tip: "Potražite protuprimjer za svoj zaključak. Može li podatke objasniti još nešto?",
    },
    {
      question: "Koja rečenica ne kaže ništa određeno?", target: 1,
      why: "Čitatelj još ne zna što ovdje znači sudjelovanje.",
      choices: [
        ["Zamijeniti „vrlo” s „iznimno”", "Naglasak je jači, ali značenje je i dalje nejasno."],
        ["Premjestiti rečenicu u zaključak", "Na drugom mjestu ista će rečenica biti jednako neodređena."],
        ["Definirati sudjelovanje u ovom istraživanju", "Čitatelj sada zna koga smo ubrojili među sudionike."],
      ],
      answer: 2, repair: "Sudjelovanje ovdje znači dolazak na barem jedan od četiri promatrana zbora građana.",
      tip: "Odredite što ključni pojmovi znače u vašem radu.",
    },
  ],
  progress: (step: number, total: number) => `${step}. od ${total}`,
  pick: "Odaberite rečenicu u odlomku.",
  hint: "Pokaži mi je",
  retry: "Potražite dalje.",
  how: "Kako biste je popravili?",
  next: "Idući primjer",
  finish: "Završi vježbu",
  done: "Na što paziti dok čitate svoj rad",
  repeat: "Ponovi vježbu",
  back: "Vrati se u rad",
} as const;
