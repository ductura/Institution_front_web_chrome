# OS-2b: prijedlog izgleda, čeka odluku vlasnika

Snimke su prijedlog, a ne stanje proizvoda. Postojeći prozori aplikacije snimljeni su u tamnoj temi (1440 i 390 px), a predloženi tekst i raspored umetnuti su samo za snimku. Svi su podaci izmišljeni.

## a) Zadrži moj tekst (`a-zadrzi-moj-tekst-*`)

- Naslov: Poslužitelj ne preuzima promjene s ovog uređaja
- Uvod: **Vaš tekst je na ovom uređaju.** Odaberite s kojim tekstom nastavljate rad. Ništa se ne briše bez vašeg izbora.
- Razlika: Istaknuto je ono što postoji samo na ovom uređaju.
- **Zadrži moj tekst:** Tekst s ovog uređaja šalje se kao nova verzija i nastavljate pisati. U zapisu ostaje napomena da dio koraka pisanja nije zaprimljen. Vidi je i nastavnik.
- **Uzmi verziju s poslužitelja:** Rad se nastavlja od zadnje verzije koju je poslužitelj zaprimio. Tekst s ovog uređaja ostaje samo kao kopija na uređaju.

## b) Koji tekst predajete? (`b-koji-tekst-predajete-*`)

- Uvod: **Na ovom uređaju je noviji tekst.** Poslužitelj ne preuzima dio promjena s ovog uređaja. Odaberite tekst, a zatim potvrdite predaju. Rad još nije predan.
- **Zadrži moj tekst i predaj ga:** Na ovom uređaju, riječi: {n}. Tekst se najprije šalje kao verzija V{n}, a zatim se predaje. U zapisu ostaje napomena da dio koraka pisanja nije zaprimljen. Vidi je i nastavnik.
- **Predaj verziju V{n} s poslužitelja:** Na poslužitelju, riječi: {n}. Noviji tekst s ovog uređaja nije dio predaje i ostaje na uređaju.
- Gumb: Natrag

Oba izbora vode na postojeću potvrdu „Predati rad?”.

## c) Provjera nije moguća (`c-provjera-nije-moguca-*`)

- Naslov: Predati rad?
- Upozorenje: **Predaje se verzija V{n} s poslužitelja.** Ne može se provjeriti ima li na ovom uređaju novijeg teksta. Ako ste pisali nakon te verzije, prije predaje otvorite rad i provjerite tekst.
- Potvrda: Predaje se tekst rada „{naslov}”, s izjavom. Riječi: {n}. Nakon predaje tekst ovog rada više nije moguće mijenjati.
- Gumbi: Natrag, Otvori rad, Predaj verziju V{n}
