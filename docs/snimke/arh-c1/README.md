# Snimke C1: radnje uz predaju

Svaka slika prikazuje isto stanje dvaput: lijevo `main` @ `bb6ef298`, desno C1 @ `8cf88fd0`. Naziv je `<stanje>-<širina>-<tema>.png`, širine 1440, 1250, 1050 i 400 px, teme svijetla i tamna: 9 stanja, 72 slike.

Snimljeno u Chromiumu nad lažnim poslužiteljem s izmišljenim podacima. Nije snimljeno nad pravim poslužiteljem, ni u Firefoxu ni u WebKitu. Lažni poslužitelj odbija zahtjev (409) kad zaslon pošalje oznaku zastarjele predaje; `main` tu oznaku ne šalje, pa zapisuje uz noviju predaju.

| Stanje | Prije (`main`) | Poslije (C1) |
| --- | --- | --- |
| `objava-zamijenjena`: nova predaja stigne prije objave procjene | Objava prolazi uz predaju koju nastavnik nije vidio | „Stigla je nova predaja. Ništa nije spremljeno na poslužitelju, a vaš je unos ostao u obrascu.”, poveznica na posljednju predaju, „Objavi” isključen |
| `objava-neizvjesna`: prva objava ostane bez odgovora (503), zatim stigne nova predaja | Ponovni pokušaj objavljuje uz novu predaju | „Stigla je nova predaja. Ne znamo je li spremljeno na poslužitelju, provjerite rad. Vaš je unos ostao u obrascu.” i poveznica |
| `vjezba-zamijenjena`: isto kod povratne informacije za vježbu | „Objava je potvrđena.” | Ista obavijest kao u prvom retku, unos ostaje |
| `skupna-zamijenjena`: skupna objava, jedan rad ima novu predaju | „Objavljeno je radova: 2.” | Dijalog ostaje otvoren: ništa nije objavljeno, odabir je zadržan, poveznica „Otvori rad: Ana Kovač” i „Osvježi popis predaja” |
| `skupna-neizvjesna`: skupna objava bez odgovora (503), pa nova predaja | „Objavi” se nudi bez upozorenja | „Stigla je nova predaja. Ne znamo je li prethodna objava provedena; odabir je zadržan.” |
| `skupna-neprovjereno`: popis predaja nije dostupan (503) | „Objavi” je dopušten | „Predaje nisu potvrđene, pa se objava ne može poslati. Pokušajte ponovno.” i „Ponovno provjeri predaje” |
| `komentari-zamijenjena`: skupna objava komentara, jedan rad ima novu predaju | „Obrađeno: 2, preskočeno: 0.” | Ništa nije objavljeno, komentari i odabir su zadržani, uz rad piše „Nova predaja” s poveznicom |
| `etapa-nova-verzija`: student preda novu verziju etape prije pregleda | Na doradu se vraća nova verzija koju nastavnik nije vidio | Pregled nije spremljen, prikaz je osvježen, napomena i rok dorade su zadržani |
| `etapa-nedostupno`: etapa se promijenila, a novo stanje nije dostupno (503) | Piše „Prikaz je osvježen.” iako nije, napomena je izgubljena | „Vaša neposlana napomena” ostaje vidljiva, piše da novo stanje nije dostupno, gumb „Učitaj ponovno stanje etapa” |

- C1 ne mijenja nijednu CSS datoteku. Razlike su u tekstu, poveznicama i dostupnosti gumba.
- Dvije polovice mogu biti različito pomaknute jer je svaka snimka usredotočena na poruku ishoda.
- Na 1050 i 400 px alati rada otvaraju se u donjem listu; sva su stanja dostupna i ondje.
