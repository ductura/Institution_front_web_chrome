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

## KaTeX: prikaz formula (kod, stilovi i fontovi)

- Paket: `katex` 0.19.1, ovisnost paketa `packages/app` i `src/components`; stilovi i fontovi dolaze iz `katex/dist` pri gradnji, nepromijenjeni.
- Fontovi: `katex/dist/fonts/KaTeX_*` (woff2, woff, ttf). Licenca: SIL Open Font License 1.1, prema zapisu u samim datotekama. Autorska prava: „Copyright (c) 2009-2010, Design Science, Inc. (<www.mathjax.org>)” i „Copyright (c) 2014-2018 Khan Academy (<www.khanacademy.org>)”; pridržano ime fonta je ime svake datoteke, npr. `KaTeX_Main`. Puni tekst licence OFL 1.1: `packages/ui/src/fonts/OFL-InstrumentSans.txt`, od retka „SIL OPEN FONT LICENSE Version 1.1”.
- Kod i stilovi. Licenca: MIT; tekst iz `katex/LICENSE`:

```text
The MIT License (MIT)

Copyright (c) 2013-2020 Khan Academy and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
