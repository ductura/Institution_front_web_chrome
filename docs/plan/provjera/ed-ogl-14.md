# ED-OGL-14: mobitel i uske širine (provjera)

Izvor: `packages/app/public/ogledni-rad/` (`mobile.css`, `editor.css`, `workspace.js`). Kod: `src/components/editor/`.
Stupci tema/širina: tamna 1440, 1250, 1050, 400 pa svijetla 1440, 1250, 1050, 400. Usporedba je brojčana iz CSS-a; ćelije koje traže stvarni prikaz ostaju prazne uz oznaku "treba preglednik" u zadnjem stupcu.
Na 1440, 1250 i 1050 px pravila telefona (dock, listovi) se ne primjenjuju u oba rada (dock je `display:none` od 761 px), pa je "isto" tamo provjereno iz CSS-a.

| stvar | ogledni rad | kod nas | T1440 | T1250 | T1050 | T400 | S1440 | S1250 | S1050 | S400 | napomena |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dock čitanja: 5 gumba (Sadržaj, Izvori, Piši, Mentor, Provjera) | workspace.js:105-115 | layout-prefs/StudentDock.tsx | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik za ikone |
| Dock: min-height 59px, gumb 48px, .73rem, gumb Piši zlatni max 67px | mobile.css:27-31 | SidePanels.module.css .dock | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Dock tipkanja: 8 tipki (Poništi, Podebljano, Stil odlomka, Navod, Umetni, Pitanje mentoru, Svi alati, Spusti tipkovnicu) | workspace.js:105-115 | StudentDock.tsx TypingKeys | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Dock tipkanja: visina 48 px, tipka 44 px | mobile.css:32, 76-77 | SidePanels.module.css .typingDock (3+44+3 = 50 px, jednako stvarnoj visini uzorka) | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Lijeva ladica (Sadržaj/Izvori) ispod 1090 px, zavjesa | mobile.css:8-14 | SidePanels.module.css .leftSheet, top 57px, min(350px,88vw) | isto | isto | | isto | isto | isto | | isto | treba preglednik (1050) |
| Desni paneli kao donji list (70dvh, 57dvh s nitima, radijus 20px) | mobile.css:40-43 | SidePanels.module.css .bottomDrawer | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Desni panel kao ladica ispod 920 px | mobile.css:15-20 | right/right-panel.css:161-196 | isto | isto | | isto | isto | isto | | isto | prag panela u kodu 1160 (BREAKPOINTS.panel), vidi otvoreno pitanje |
| Dijalog kao donji list (max 93dvh, radijus 20px 20px 0 0) | mobile.css:45-47 | ogl-dialog.module.css:130, OglModal.module.css:94, AllTools.module.css:62 | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Zavjesa (scrim) iza ladice/dijaloga | mobile.css:12-14 | SidePanels.module.css, ogl-dialog | isto | isto | isto | | isto | isto | isto | | treba preglednik |
| Toast iznad trake: bottom 68px + safe-area, .86rem na 760 | mobile.css:44, editor.css:168 | layout-prefs/StudentManuscript.module.css:189-233 | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Redak postavke (.settingLine) na 760 px: strelica 33 px | mobile.css (760) | ogl-modal/OglModal.module.css:61-63, 107 | isto | isto | isto | isto | isto | isto | isto | isto | |
| 382 px: zbijeni razmaci | mobile.css (382) | SidePanels.module.css, right-panel.css, ogl-dialog.module.css:88-98 | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Pejzaž s tipkovnicom (max-height 540) i gumb Spusti tipkovnicu | mobile.css:80-84 | StudentDock.tsx LandscapeKeyboardButton, SidePanels.module.css .landscapeKeyboard | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Oznaka brenda skrivena ispod 360 px | mobile.css (359) | toolbar/ToolbarBehaviour.module.css (359) | isto | isto | isto | isto | isto | isto | isto | isto | |
| Dodirne mete najmanje 44 px | mobile.css:76 | prototype-look.css (coarse pointer), SidePanels.module.css | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| prefers-reduced-motion i print | mobile.css (kraj) | prototype-look.css | isto | isto | isto | isto | isto | isto | isto | isto | |
| Prag telefona: 760 px | mobile.css:40 | layout-settings.ts BREAKPOINTS.phone = 640, Layout.module.css miješa 640 i 760 | isto | isto | | isto | isto | isto | | isto | 400 i 375 su ispod oba praga; razlika se vidi samo 641-760, vidi otvoreno pitanje |

Zbroj: 17 redaka, 0 ćelija "popravljeno" (nijedna razlika na 400 i 375 px nije nađena), ćelije bez potvrde: dodane oznake "treba preglednik".

## Otvorena pitanja

- Prag telefona u kodu je 640 px (BREAKPOINTS.phone), u oglednom radu 760 px; prag desnog panela 1160 px prema 920 px. Mijenjanje dira zajednički raspored (`layout-settings.ts`, `Layout.module.css`) i ne utječe na 400 i 375 px; prepušteno odluci.
- Snimke na 400 i 375 px s dodirom nisu napravljene (nema preglednika ni Playwrighta zbog diska).
