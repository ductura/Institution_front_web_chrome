# ED-OGL-12: izbornici, provjera prema oglednom radu

Ćelije: `isto`, `popravljeno <commit>`, `namjerno drugačije: <razlog>` ili prazno uz „treba preglednik”.
Redoslijed ćelija u svakom retku: tamna 1440, 1250, 1050, 400; svijetla 1440, 1250, 1050, 400.
Mjesto u oglednom radu je `packages/app/public/ogledni-rad/`. Brojke su uspoređene iz CSS-a (`editor.css`, `ogl-dialog.module.css`, `AllTools.module.css`); bez preglednika nisu potvrđeni prikazi na širinama, pa su ćelije prazne.

| Stavka | Ogledni rad | Naš kod | Tamna 1440/1250/1050/400 | Svijetla 1440/1250/1050/400 | Napomena |
|---|---|---|---|---|---|
| Promijeni odabir: tri retka bez kartica, crta ispod, strelica desno | tools.js:232, editor.css:169 `.entry` | `src/components/editor/commands/CaseDialog.tsx`, `AllTools.module.css` `.entry.row` | popravljeno (ovaj commit) x4 | popravljeno (ovaj commit) x4 | prije su bili okvirne kartice u mreži; treba preglednik za potvrdu |
| Promijeni odabir: bez odabira poruka „Prvo odaberi tekst.” | tools.js:232 | `sample-c-answers.tsx:58` (stavka se nudi samo uz odabir) | treba preglednik | treba preglednik | palete nude stavku samo uz odabir |
| Svi alati: pretraga, skupine, „Nema rezultata.” | tools.js:11-16 | `AllTools.tsx`, `AllTools.module.css` | isto (CSS brojke: gap 13, padding 13, radijus 8, .94rem/540) x4 | isto x4 | ED-OGL-3; prikaz treba preglednik |
| Svi alati: Enter u pretrazi pokreće prvi prikazani | tools.js:11 | `AllTools.tsx` (combobox, Enter bira istaknuti) | isto | isto | pokriveno `all-tools.dom.test.tsx` |
| Umetni: jedna skupina „Dodaj u tekst” | tools.js (insertKeys) | `toolbar/InsertPalette.tsx` | isto | isto | ED-OGL-4 |
| Ukloni poveznicu (jedna poveznica uklanja se odmah; inače popis) | tools.js:361-370 | `toolbar/StudentToolbar.tsx`, `link/UnlinkDialog.tsx`, `link/link-commands.ts` | popravljeno 95143f8d (popis i „Zadrži tekst”) | treba preglednik | tema i 400 px nisu mjereni |
| Ukloni poveznicu: „Nema običnih poveznica u radu.” | tools.js:369 | `link/UnlinkDialog.tsx` | popravljeno 95143f8d | treba preglednik | prozor umjesto obavijesti |
| Izmjene od zadnje predaje: prethodna/sljedeća | tools.js:322-336 | `StudentToolbar.tsx:557-565`, `next-submitted-change.ts` | isto (pomak i obrub oko promjene) | isto | prikaz u prozoru „diff” drugačiji: lista odlomaka umjesto jednog s usporedbom riječi; otvoreno pitanje |
| „/” na početku riječi | app.js:203-231 (otvara Svi alati) | `triggers/TriggerPopover.tsx`, `items.ts` | namjerno drugačije: umetnuti izbornik uz kursor | namjerno drugačije: umetnuti izbornik uz kursor | bogatiji od oglednog (naredbe uz kursor, strelice, Enter, Tab, Esc); e2e `e2e/editor-izbornici-ogl.spec.js` |
| „@” na početku riječi | app.js:203-231 (otvara Stil citiranja) | `triggers/TriggerPopover.tsx` | namjerno drugačije: popis izvora uz kursor | namjerno drugačije: popis izvora uz kursor | isto |
| Brza stavka „Upiši znak” u prozoru | app.js `showQuickKey` | nema (Esc zatvara izbornik i znak ostaje u tekstu) | namjerno drugačije | namjerno drugačije | naš izbornik ne zamjenjuje znak |
| Stil odlomka: oblici i skupina Tekst | tools.js:157-160 | `ogl-naredbe-a/SampleADialogs.tsx` | popravljeno (mreža kartica, široki prozor, ikone, Kôd, Podcrtano i Precrtano kad shema ima oznake); poravnanje i uvlaka: otvoreno pitanje (shema), nisu dodani | treba preglednik | skupina Tekst: podebljano, kurziv, podcrtano, precrtano, popis |
| Kontekstni izbornik i „Više” | tools.js, workspace.js | `toolbar/context-menu-model.ts`, `selection-bubble/TextMenu.tsx` | namjerno drugačije: u oglednom ih nema | treba preglednik | pregled čitanjem koda |
| „⋯” (Svi alati i naredbe) | workspace.js:99, app.js:207 | `commands/AllTools.tsx` | isto: otvara isti prozor; Enter pokreće prvi odgovarajući, Esc zatvara | treba preglednik | pregled čitanjem koda |

Brojevi: 13 redaka; „popravljeno” 1 (8 ćelija), „namjerno drugačije” 5 redaka, „isto” 5 redaka, „treba preglednik” 2 retka i sve ćelije prikaza po širinama.

## Otvorena pitanja

1. „/” i „@”: odluka lab-editora: ostaje naš izbornik uz kursor; tipke (strelice, Enter, Tab, Esc) postoje, e2e je napisan, nije pokrenut.
2. (riješeno) Ukloni poveznicu: popis i „Zadrži tekst” dodani.
3. Izmjene od zadnje predaje: ostaje otvoreno prema odluci lab-editora.
