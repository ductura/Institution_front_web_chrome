# Studentski dijelovi predanog rada

`student.js` je bajt po bajt iz `ductura/.github` @ `35b3386b2b6656383099b9cffdf5d4da3e7bc539`, `prototipovi/editor-student-predano/predaja/student.js`. Zbroj provjerava `packages/app/src/host/student/submission/after/izvor.test.ts`.

Aplikacija pokreće `after/student-parts.ts`: funkcije iz odjeljka „studentski prikaz” izvornika, istim imenima i oznakama, kroz `parts` zajedničkog okvira (`packages/app/src/host/submitted`). Stil i pokret dolaze iz okvira, pa ovdje nema vlastitih `transition`, `animation` ni `prefers-reduced-motion`.

## Namjerne zamjene

| Mjesto u izvorniku | Kod nas | Razlog |
|---|---|---|
| stanje iz adrese (`ceka`, `osvrt`, `dorada`) | iz povijesti predaje, objavljenog osvrta i vraćanja na doradu | stvarno stanje |
| vlastiti `mast`, `manuscript`, `toc`, `endChapter` | zajednički okvir uz `tabs`, `mainAction`, `beforeSheet` | jedan okvir za obje uloge |
| tekst odlomka | naš prikaz teksta; tablice, slike i literatura prenose se cijele (`host/submitted/engine-sheet.ts`) | motor teksta |
| odgovor se odmah pojavi | šalje se poslužitelju jednom; ako nije prihvaćen, tekst ostaje u polju uz razlog | stvarno slanje |
| osvrt po stavkama (pohvale, prijedlozi, pitanja) | samo tekst osvrta | stavke dolaze s ED-PREDANO-OSVRT-STAVKE-SRV |
| popis dorade iz oglednih podataka | zadnji plan dorade, a bez njega otvoreni obvezni komentari | stvarni podaci |
| stavka bez mjesta u radu je gumb | običan redak | gumb ne bi radio ništa |
| nema | poruka i „Pokušaj ponovno” za svaki dio koji se nije učitao | dio koji fali ne smije izgledati kao prazan |
| nema | „Uz predaju” u izborniku i gumb na dnu „O predaji”: povlačenje, prilozi, ocjena, upute, nastanak rada | postojeće radnje predanog rada |
| nema | „Moji radovi” u izborniku | izlaz iz predanog rada |
| oznaka mjesta za nastavak čuva se na uređaju | na poslužitelju, isto mjesto kao „Dokle sam stao” u editoru; literatura i dodaci nemaju svoj odlomak pa se pamti zadnji iznad njih | radi na svakom računalu, a vidi je samo student |
| „Otvori editor” samo zatvara prozor | otvara editor istog rada (`?pisanje=1`) | stvarna radnja |

## Gdje stvarni podatak ulazi u HTML

| Podatak | Funkcija | Zaštita |
|---|---|---|
| opis stanja, datum predaje | `receiptCard`, `beforeSheet` | `esc` |
| naziv poglavlja, citat, komentar, odgovor, ime | `commentBox`, `atBlock` | `esc` |
| nacrt odgovora | `commentBox` (`textarea`) | `esc` |
| nastavnik, datum i tekst osvrta | `osvrtTijelo` | `esc`, zatim samo `\n` u `<br>` |
| tekst stavke dorade | `doradaTijelo` | `esc` |
| poveznice na reprodukciju i radove | `foot`, `menuOptions` | `esc` u `href` |
| oznake komentara | `data-act`, `data-kom`, `data-odgovor` | `esc`, u upitu `CSS.escape` |

Test u `student-parts.dom.test.ts` stavlja `<img src=x onerror=…>` i navodnike u svako polje, u sva tri stanja.
