# Izgled studentskih stranica

Uzor je stranica „Moji zadaci” (`home/TaskDesk.tsx`, `home/TaskPanel.tsx`), koju je Daniel odobrio 25. 12. 2026. Sve studentske stranice izgledaju kao ona: ista ruka, isti razmaci, isti papir. Bočna traka ostaje kakva jest.

## Što se koristi

- `Look.tsx`: `LookPage` (naslov, tihi redak, povratak, radnje, širina `wide` ili `narrow`), `Find` (pretraga), `Fact` (redak činjenice), `ICONS`.
- `look.module.css`: jedino mjesto za zajednički izgled. Stranica dodaje samo ono što je njezino, u vlastiti mali modul, s bojama iz varijabli (`--line`, `--lift`, `--picked`, `--paper`, `--shade`, `--c1` do `--c6`, `--ink`, `--ink-3`, `--accent`).

| Klasa | Za što |
| --- | --- |
| `btn`, `btn main` | gumb; na jednoj stranici ili u jednom oknu najviše jedan `main` |
| `tabs` | prikazi s brojem, podvučeni odabrani |
| `items`, `row`, `day`, `end`, `none` | popis: datum velikim brojkama, podebljan naslov, tihi redak, stanje desno |
| `course` uz `data-slot` | naziv kolegija s njegovom bojom (`home/desk.ts`, `courseSlots`) |
| `desk`, `panel`, `top`, `when` | popis lijevo, odabrana stavka desno |
| `paper`, `in`, `cover`, `stamp`, `note` | list papira, isti kao u uređivaču |
| `act`, `bar`, `pips` | napredak i glavni gumb |
| `more`, `facts`, `step`, `text`, `told`, `link` | koraci, činjenice i tekst ispod crte |

## Pravila

1. Prvo ono što student ovdje treba napraviti ili saznati. Ostalo je tiho, ispod crte ili iza klika.
2. Bez kartice u kartici, bez okvira oko svega: red drže razmak, tipografija i tanka crta. Papir je jedini bijeli lik.
3. Gdje se vidi rad, vidi se papir s pravim tekstom ili naslovnicom, ne ikona.
4. Tablica je prava tablica, s crtama redaka i stupaca (`@ductura/ui`, `table`).
5. Bez srednje točke, bez obojene crte uz rub, bez ukrasnih ikona, bez uputa koje ponavljaju ono što se vidi.
6. Crtež je dovršen do detalja, jednako u tamnoj i svijetloj temi te na mobitelu (390 px, dodir 44 px, polja 16 px).
7. Za jednu stvar vrijedi jedno CSS pravilo. Staro se briše, ne nadjačava.
8. Podatak kojeg nema ne izmišlja se ni ne zamjenjuje; stanja učitavanja, pogreške, praznog i isteka prijave ostaju.
