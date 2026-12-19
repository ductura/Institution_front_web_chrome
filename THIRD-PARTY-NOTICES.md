# Obavijesti o tuđim komponentama

## hr-dict: hrvatski rječnik za pravopisnu provjeru

- Datoteke: `packages/lekta/dict/hr_HR.aff`, `packages/lekta/dict/hr_HR.dic` (i jednaka kopija u `packages/app/public/dictionaries/hr/`).
- Izvor: OpenOffice hrvatski rječnik (hr HR), autor Denis Lackovic (delacko@linux.hr), 2003.
- Licenca: LGPL/SISSL (dvojna). Tekst licence i izvorni opis: `packages/lekta/dict/DICTIONARY-LICENSE.txt`.
- Rječnik je uključen kao zasebna, NEPROMIJENJENA datoteka podataka (bajt za bajt kao izvor; sažeci u `packages/lekta/ductura/hr-dict.test.ts`). Vlastite dopune su u zasebnoj datoteci `packages/lekta/dict/hr-dopune.ts` (izvor svake riječi u `hr-dopune-izvori.tsv`) i ne mijenjaju rječnik.
- Rječnik se u pregledniku čita lokalno (Hunspell, WebAssembly) i ne šalje se nikamo; tekst rada nikad ne napušta preglednik.

## prosemirror-dev-tools: pregled stanja editora (samo razvojna gradnja)

- Paket: `prosemirror-dev-tools` 4.3.0, razvojna ovisnost paketa `packages/app`; u produkcijskom paketu ga nema (`packages/app/src/host/editor/pm-devtools/pm-devtools.production.test.ts`).
- Licenca: MIT. Posredne ovisnosti (provjereno 19. 12. 2026.): `@babel/runtime`, `jotai`, `jsondiffpatch`, `nanoid`, `react-dock`, `react-json-tree` MIT; `@compiled/react` Apache-2.0; `html` BSD. Nijedna nije copyleft.
- Uključuje se samo gradnjom s `NEXT_PUBLIC_DUCTUS_PM_DEVTOOLS=1` izvan produkcije.
