import { citingAndSubmittingHr } from "../../help/messages.hr";
import type { Guide } from "../../help/guide";

/**
 * UPUTE-NASTAVNIK-ADMIN: the teacher's guide, text only. It explains the pages a teacher has today
 * (assignment, Asistent and tools, review, the student's objections) and promises nothing else; every
 * label in „…” is quoted from the catalogue of its page and every link is a page the teacher may open.
 */
export const teacherGuideHr: Guide = {
  title: "Upute za nastavnika",
  lead: "Kratke upute za nastavnika: zadatak, pravila o Asistentu, pregled rada i prigovori studenta. Stranica ne učitava nikakve podatke o vašim studentima.",
  groups: [
    {
      id: "zadatak",
      title: "Zadatak",
      sections: [
        {
          id: "novi-zadatak",
          title: "Novi zadatak",
          intro: "Kolegij izrađuje administrator fakulteta i dodjeljuje ga nositelju. Vi u svom kolegiju izrađujete zadatke.",
          steps: [
            "Na „Moji kolegiji” odaberite „Novi kolegij i zadatak”, pa kolegij koji vam je dodijeljen.",
            "Ispunite dijelove „Osnovno”, „Rok i opseg”, „Pravila o Asistentu i alatima” i „Pravila predaje”.",
            "„Pregled i objava” samo pokazuje podatke zadatka; ništa se još ne objavljuje.",
            "„Objavi zadatak” objavljuje zadatak. Upisani studenti vide ga u svojim zadacima i dobivaju obavijest u aplikaciji.",
          ],
          links: [
            { href: "/nastavnik/moji-kolegiji", label: "Moji kolegiji" },
            { href: "/nastavnik/zadatak/novi", label: "Novi zadatak" },
          ],
        },
        {
          id: "medjurokovi",
          title: "Međurokovi i nova verzija",
          intro: "Međurokove dodajete nakon objave, na stranici zadatka „Nova verzija zadatka”.",
          steps: [
            "U dijelu „Međurokovi” odaberite „Dodaj međurok”, pa „Spremi međurokove”. Svaki datum je između otvaranja i roka, najviše 20 međurokova.",
            "Izmjena zadatka je nova verzija. Student je potvrđuje prije nego što nastavi pisati.",
          ],
        },
        {
          id: "produljenje",
          title: "Produljenje roka",
          intro: "Nakon objave rok se mijenja samo produljenjem, a svako produljenje se bilježi.",
          steps: [
            "Na „Produljenje roka” odaberite „Jedan student” ili „Svi studenti zadatka”, upišite „Novi rok” i „Razlog”, pa „Zabilježi produljenje”.",
            "Zahtjeve studenata za produljenje i kasnu predaju rješavate s „Odobri” ili „Odbij”.",
            "Zapis o produljenju ostaje i kad rok prođe.",
          ],
        },
      ],
    },
    {
      id: "asistent",
      title: "Asistent i alati",
      sections: [
        {
          id: "pravilo",
          title: "Pravilo o Asistentu",
          intro: "Kolegij ima pravilo o AI pomoći koje odabere administrator kad izrađuje kolegij. Pravilo zadatka može ga samo suziti, ne proširiti.",
          steps: [
            "Pravilo kolegija je jedno od: „AI pomoć nije dopuštena”, „AI pomoć je djelomično dopuštena” ili „AI pomoć se potiče uz pravila kolegija”.",
            "Za zadatak u dijelu „Asistent u Ducturi” birate „Kao u kolegiju: dopušten za sažimanje literature i objašnjenje pojma, uz izjavu”, „Samo sažimanje literature, uz izjavu” ili „Nije dopušten u ovom zadatku”.",
            "Za „Vanjski alati” birate „Dopušteni uz izjavu (kao u kolegiju)” ili „Nisu dopušteni u ovom zadatku”.",
            "U novoj verziji zadatka dopuštenu uporabu možete samo ukloniti, ne i dodati.",
          ],
        },
        {
          id: "izjava",
          title: "Izjava studenta",
          intro: "Uz predaju student daje izjavu o korištenju generativne umjetne inteligencije.",
          steps: [
            "Izjavu čitate u „Pregled rada”, na kartici „Izjava”.",
            "„Pregledaj razgovor” otvara razgovore uz izjavu.",
          ],
        },
      ],
    },
    {
      id: "pregled",
      title: "Pregled rada",
      sections: [
        {
          id: "komentari",
          title: "Komentari",
          intro: "U prikazu rada komentirate u „Komentari i prijedlozi”. Isti komentar vidi i student.",
          steps: [
            "„Dodaj komentar” piše komentar, a „Veži uz odlomak” veže ga uz mjesto u tekstu.",
            "„Odgovori” nastavlja razgovor, a „Riješi” zatvara komentar.",
            "Česte komentare spremite u „Banka komentara”. Vidite ih samo vi.",
          ],
          links: [{ href: "/nastavnik/banka-komentara", label: "Banka komentara" }],
        },
        {
          id: "pregled-rada",
          title: "Kartice pregleda rada",
          intro: "„Pregled rada” ima kartice „Tekst”, „Sažetak”, „Podrijetlo”, „Reprodukcija”, „Usporedba” i „Izjava”.",
          steps: [
            "Podaci o nastanku teksta služe razgovoru sa studentom. Nepoznato podrijetlo traži objašnjenje, ne sankciju.",
            "U Ducturi spremate radnu ocjenu. Službenu ocjenu upisujete zasebno u Merlinu ili ISVU-u.",
            "„Izvezi PDF rada” daje rad za ispis.",
          ],
        },
        {
          id: "predaje",
          title: "Predaje zadatka",
          intro: "„Predaje zadatka” otvarate s kartice zadatka u kolegiju.",
          steps: [
            "„Otvori verziju” otvara predanu verziju samo za čitanje; svako otvaranje se bilježi.",
            "„Preuzmi sve predaje” daje sve predaje odjednom; u probnom zadatku skupno preuzimanje nije dostupno.",
            "Za odabrane studente su tu „Produlji rok”, „Vrati na doradu” i „Objavi komentare”. Objava se ne može povući.",
          ],
        },
      ],
    },
    {
      id: "prigovor",
      title: "Objašnjenja i prigovori studenta",
      sections: [
        {
          id: "prigovor",
          title: "Što student može dodati",
          intro: "Student može uz događaj u zapisu svog rada dodati objašnjenje ili prigovor.",
          steps: [
            "Vidite ih u „Pregled rada”, u dijelu „Objašnjenja i prigovori studenta”, s oznakom „Dopuna” ili „Prigovor”.",
            "Ovdje se ništa ne označava riješenim i ništa ne ulazi u ocjenu.",
            "Vide ih samo nastavnik zadatka i mentor rada.",
            "Studentu odgovarate komentarom u radu.",
          ],
        },
      ],
    },
    citingAndSubmittingHr,
  ],
};
