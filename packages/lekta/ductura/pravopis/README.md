# Presude za provjeru pravopisa

`hunspell-verdicts.tsv` je zamrznuti skup od 30 000 tokena s presudom (`1` točno, `0` pogrešno). Test `ductura/pravopis.test.ts` traži da naša provjera pravopisa (`dict/spell/`) da istu presudu za svaki token.

## Podrijetlo tokena

- Svi tokeni nastali su iz oblika iz hr-dicta (`dict/hr_HR.dic` i `.aff`, nepromijenjeni) i iz izmišljenih nizova. Nema studentskih tekstova ni osobnih podataka.
- Izmjene oblika su strojne i nasumične, sa stalnim sjemenom:
  - brisanje, umetanje, zamjena i zamjena susjednih slova;
  - č/ć/đ/dž/š/ž bez dijakritika i obrnuto;
  - velika i mala slova;
  - crtice, apostrofi i točke (pravila BREAK);
  - tipografski apostrof (ICONV);
  - brojevi i razmaci.
- 22 000 redaka uzeto je ravnomjerno iz skupa pogrešnih izmjena, a 8 000 iz skupa kombinacija (BREAK, ICONV, velika slova, brojevi).

## Kako su presude dobivene

Presude je jednom, izvan repoa, dao Hunspell (paket `hunspell-asm`) nad istim rječnikom. Hunspell je korišten samo kao **crna kutija**: dobio je token, a vratio da ili ne. Njegov kod nije čitan ni prenesen, a naša je provjera pisana od nule (clean-room). Skripta koja zove Hunspell nije u repou i repo je ne treba. Datoteka se ne regenerira u CI-ju.

## Oblik

Prva dva retka počinju s `# ` i opisuju datoteku. Svaki sljedeći redak je `token<TAB>presuda`. Token može sadržavati razmak, pa se redak dijeli na **zadnjem** tabulatoru.
