# ED-OGL-15: provjera načina rada i stanja prema oglednom radu

Ogledni rad: `packages/app/public/ogledni-rad/` (sažete datoteke; broj je redak u njima). Stupci širina su tamna (T) i svijetla (S) tema na 1440, 1250, 1050 i 400 px.
Ćelija sadrži samo „isto”, „popravljeno <commit>” ili „namjerno drugačije: <razlog>”. Prazna ćelija označena s „treba preglednik” ne može se potvrditi bez preglednika; snimke radi lab-editor središnje.

| Stvar | Ogledni rad | Naš kod | T 1440 | T 1250 | T 1050 | T 400 | S 1440 | S 1250 | S 1050 | S 400 |
|---|---|---|---|---|---|---|---|---|---|---|
| Fokus skriva zaglavlje i bočne ploče, a traka alata ostaje | editor.css:69, 226 | `src/components/editor/SidePanels.module.css` (`data-work-experience`, `data-editor-tools`), `layout/EditorShell.tsx` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | treba preglednik | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | treba preglednik |
| Gumb fokusa u traci: Maximize „Pisanje bez ometanja”, u fokusu Minimize „Izađi iz fokusa” | workspace.js:99 | `packages/app/src/host/editor/toolbar/FocusToolButton.tsx`, `shell/tool-icons/focus-exit.svg`, `shell/prototype-look.css` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | treba preglednik | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | treba preglednik |
| Bez zasebnog plutajućeg izlaza iz fokusa u radnom prostoru | editor.css:69 (nema ga) | `layout-prefs/EditorPanelLayout.tsx` (`focus && !student`) | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` |
| `run('focus')` prebacuje (paleta, Alt+F, gumb) | app.js:23 | `layout-prefs/focus-mode.ts` (`requestFocusMode`, `requestedFocus`) | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` |
| Štoperica na kraju izlazi iz fokusa | app.js:91–92 | `DialogsBHost.tsx` (područje agenta 11) zove `requestFocusMode()`; sada prebacuje | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` |
| Esc ide korak po korak: prvo fokus, pa čitanje | app.js:212 | `src/components/editor/EditorPageWork.tsx` (`leave`, `[data-focus="true"]`) | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` | popravljeno `619a8284` |
| Otvaranje lijeve ili desne ploče izlazi iz fokusa | app.js:12 | `EditorPanelLayout.tsx` (Ctrl+\\ i zahtjev ploče) | isto | isto | isto | isto | isto | isto | isto | isto |
| Fokus na mobitelu | mobile.css:6, 36 | područje agenta 14 | treba preglednik | | | | | | | |
| Čitanje: ogledni zadržava alate čitanja, naš skriva traku i nudi „Zatvori čitanje” | app.js (način `read`), editor.css | `EditorPageWork.tsx` (`hidden={reading}`, `inert`) | treba preglednik | | | | | | | |
| Provjera (pregledni način) | app.js (način `review`), review.js | `experience/work-experience.ts`, `writingPanel` (zajedničko) | treba preglednik | | | | | | | |
| Predan rad | ogledni nema zaokret nakon predaje | `host/student/submission/` | namjerno drugačije: odluka 7. 12., nastavnik nakon predaje dobiva drugačiji raspored | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto |
| „U memoriji” kad spremanje ne uspije | engine.js:4, 7; model.js:114–133; app.js:291 | stanje spremanja na poslužitelju | namjerno drugačije: spremanje ide preko `/api/v1`, ne u preglednik; otvoreno pitanje | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto | namjerno drugačije: isto |
| Rad bez veze | ogledni nema | stanje veze editora | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema |
| Odjavljena sesija | ogledni nema | prijava AAI | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema | namjerno drugačije: ogledni nema |
| Prazan popis (`empty()`, `.empty`) | editor.css:197 | prazna stanja ploča (područje agenta 16) | treba preglednik | | | | | | | |
| Greška i obavijest (`#error:not(:empty)`, `#toast:empty`) | editor.css | obavijesti editora | treba preglednik | | | | | | | |
| Prazna stranica (`[data-page]:empty`), pisaći stroj, znak odlomka | editor.css | list editora | treba preglednik | | | | | | | |
| `theme-color` prema temi | index.html, app.js | `packages/app` glava stranice | treba preglednik | | | | | | | |
| `.typing` na mobitelu | mobile.css:32–35, 49, 76–84 | područje agenta 14 | treba preglednik | | | | | | | |

## Otvorena pitanja (diraju predaju, evidenciju ili spremanje)

1. Predan rad: ogledni nema gumb „Predano” s potvrdom; dodati ga znači dirati predaju.
2. Predan rad: isključeni prekidači pisanja i mentora; to je pravo, ne izgled.
3. „U memoriji”: naš rad se sprema na poslužitelj; lokalni način bez poslužitelja dira spremanje i evidenciju.
4. Odjavljena sesija i rad bez veze: ogledni ih nema; ponašanje ostaje naše.
5. Traka u čitanju: ogledni zadržava alate, naš ih skriva; preklapa se s agentima 12 i 13.
