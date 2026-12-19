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
| Ukloni poveznicu (jedna poveznica uklanja se odmah) | tools.js:361-370 | `toolbar/StudentToolbar.tsx:793`, `link/link-commands.ts` | isto | isto | popis više poveznica („Zadrži tekst”) nije u našem kodu, otvoreno pitanje |
| Ukloni poveznicu: „Nema običnih poveznica u radu.” | tools.js:369 | poruka `linkHr.noLink` (obavijest) | namjerno drugačije: obavijest umjesto prozora | namjerno drugačije: obavijest umjesto prozora | nema prozora izbora |
| Izmjene od zadnje predaje: prethodna/sljedeća | tools.js:322-336 | `StudentToolbar.tsx:557-565`, `next-submitted-change.ts` | isto (pomak i obrub oko promjene) | isto | prikaz u prozoru „diff” drugačiji: lista odlomaka umjesto jednog s usporedbom riječi; otvoreno pitanje |
| „/” na početku riječi | app.js:203-231 (otvara Svi alati) | `triggers/TriggerPopover.tsx`, `items.ts` | namjerno drugačije: umetnuti izbornik uz kursor | namjerno drugačije: umetnuti izbornik uz kursor | bogatiji od oglednog (naredbe uz kursor, strelice, Enter, Tab, Esc); e2e `e2e/editor-izbornici-ogl.spec.js` |
| „@” na početku riječi | app.js:203-231 (otvara Stil citiranja) | `triggers/TriggerPopover.tsx` | namjerno drugačije: popis izvora uz kursor | namjerno drugačije: popis izvora uz kursor | isto |
| Brza stavka „Upiši znak” u prozoru | app.js `showQuickKey` | nema (Esc zatvara izbornik i znak ostaje u tekstu) | namjerno drugačije | namjerno drugačije | naš izbornik ne zamjenjuje znak |
| Stil odlomka: poravnanje, uvlaka, oblici, skupina Tekst | tools.js:157-160 | `StudentToolbar.tsx`, `WorkEditorPage.tsx` (ED-OGL-3a) | treba preglednik | treba preglednik | nije mjereno ovdje |
| Kontekstni izbornik, „⋯”, „Više” | tools.js, workspace.js | `toolbar/context-menu-model.ts`, `selection-bubble/TextMenu.tsx` | treba preglednik | treba preglednik | nije mjereno ovdje |

Brojevi: 13 redaka; „popravljeno” 1 (8 ćelija), „namjerno drugačije” 5 redaka, „isto” 5 redaka, „treba preglednik” 2 retka i sve ćelije prikaza po širinama.

## Otvorena pitanja

1. „/” i „@”: zadržati naš izbornik uz kursor (namjerno drugačije) ili dodati i ponašanje oglednog (otvaranje prozora)? Ostavljeno kako je.
2. Ukloni poveznicu uz više poveznica: dodati prozor s popisom i „Zadrži tekst”? Dira dokument pa traži odluku.
3. Izmjene od zadnje predaje: prikaz po jednoj izmjeni s usporedbom riječi dira predaju i dokaze; nije mijenjano.
