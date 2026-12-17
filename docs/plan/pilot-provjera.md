# Provjera prije prve probne grupe

Za svaku provjeru zabilježi verzije weba, poslužitelja i Preloadera, preglednik, uređaj i ishod. Koristi izmišljeni kolegij i rad. Zaustavi probu ako nestane već spremljena izmjena, pojavi se dvostruka predaja ili se prikaže potvrda za pogrešnu verziju.

## Ponovljive provjere

Iz korijena web repozitorija pokreni provjere s lokalnim podacima.

```sh
pnpm --dir packages/editor-core exec vitest run src/journal src/sync
pnpm --dir packages/app exec vitest run editor/save-status student/submission/revision student/submission/history student/submission/submit teacher/revision
pnpm --dir packages/app exec playwright test e2e/save-status.spec.ts e2e/editor-otpornost.spec.ts e2e/student-submission.spec.ts e2e/teacher-student-sync.spec.ts
```

U tim provjerama odgovori poslužitelja su simulirani. Za stvarni lokalni poslužitelj pripremi [lokalni stog](../../e2e/sistem/README.md) i pokreni cijeli skup redom kako bi mentorski test imao već predan rad.

```sh
pnpm test:sistem
```

U izvještaju provjeri rezultate za otvaranje rada, tipkanje, prekid mreže, ponovljeno slanje, drugu karticu, predaju i nastavnikov pregled. Usporedi normalizirana vremena s [pragovima](../../e2e/sistem/perf-budzet.json).

## Ručna proba na dva uređaja

1. Nastavnik objavi zadatak. Student se upiše i otvori novi rad na računalu. Provjeri da naslov zadatka i kolegij odgovaraju odabiru.
2. Isključi mrežu na računalu. Dodaj prepoznatljivu rečenicu. Čim se za izmjenu pojavi potvrda spremanja na uređaju, zatvori karticu. Vrati mrežu i ponovno otvori rad u istom profilu preglednika. Rečenica mora biti prisutna jednom.
3. Nakon potvrde poslužitelja otvori isti rad na telefonu. Usporedi rečenicu. Dok je računalo bez mreže izmijeni rad na oba uređaja. Vrati vezu. Provjeri može li autor odlučiti koju verziju zadržati bez tihog prepisivanja.
4. Student preda rad. Zabilježi broj pokušaja i reviziju. Nastavnik vrati rad s komentarom i rokom. Provjeri prikaz komentara na mobitelu. Student uredi rad, ponovi predaju i osvježi stranicu. Povijest mora imati dva pokušaja, samo drugi važeći. Nastavnik mora vidjeti zadnju reviziju.
5. Na stagingu provjeri vraćanje iz skrivene kartice i povratak nakon mirovanja. Provjeri učitavanje obavijesti i nastavak spremanja nakon buđenja servera. Izbjegavaj ponavljane provjere koje bi ga držale budnim.

## Odluka o početku

Za svaki korak zapiši prošao, nije prošao ili nije provjeren. Neprovjerene korake ponovi prije pozivanja sudionika. Ako proba ne prođe, zabilježi korak, vrijeme i razliku između očekivanog i zatečenog stanja. Ne briši lokalne podatke dok se ne utvrdi gdje je zadnja verzija.
