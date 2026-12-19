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
| Lijeva ladica (Sadržaj/Izvori) ispod 1090 px, zavjesa | mobile.css:8-14 | SidePanels.module.css .leftSheet, top 57px, min(350px,88vw) | isto | isto | isto | isto | isto | isto | isto | isto | 1050: rail query 1090 = prag uzorka, lijevo je ladica u oba rada |
| Desni paneli kao donji list (70dvh, 57dvh s nitima, radijus 20px) | mobile.css:40-43 | SidePanels.module.css .bottomDrawer | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Desni panel kao ladica ispod 920 px | mobile.css:15-20 | right/right-panel.css:161-196 | isto | isto | isto | isto | isto | isto | isto | isto | 1050: radni prikaz studenta koristi WORK_EXPERIENCE_BREAKPOINTS.panel 920, desni panel stoji uz rad kao u uzorku (test EditorPanelLayout.dom.test.tsx 921 i 1050); opći ovitak ostaje 1160 |
| Dijalog kao donji list (max 93dvh, radijus 20px 20px 0 0) | mobile.css:45-47 | ogl-dialog.module.css:130, OglModal.module.css:94, AllTools.module.css:62 | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Zavjesa (scrim) iza ladice/dijaloga | mobile.css:12-14 | packages/ui Dialog.module.css i Drawer.module.css (var(--scrim)) | isto | isto | namjerno drugačije: zavjesa je token --scrim iz packages/ui, izvan opsega (uzorak #0006) | namjerno drugačije: zavjesa je token --scrim iz packages/ui, izvan opsega (uzorak #0006) | isto | isto | namjerno drugačije: zavjesa je token --scrim iz packages/ui, izvan opsega (uzorak #0006) | namjerno drugačije: zavjesa je token --scrim iz packages/ui, izvan opsega (uzorak #0006) | stvarna boja zavjese: treba preglednik |
| Toast iznad trake: bottom 68px + safe-area, .86rem na 760 | mobile.css:44, editor.css:168 | layout-prefs/StudentManuscript.module.css:189-233 | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Redak postavke (.settingLine) na 760 px: strelica 33 px | mobile.css (760) | ogl-modal/OglModal.module.css:61-63, 107 | isto | isto | isto | isto | isto | isto | isto | isto | |
| 382 px: zbijeni razmaci | mobile.css (382) | SidePanels.module.css, right-panel.css, ogl-dialog.module.css:88-98 | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Pejzaž s tipkovnicom (max-height 540) i gumb Spusti tipkovnicu | mobile.css:80-84 | StudentDock.tsx LandscapeKeyboardButton, SidePanels.module.css .landscapeKeyboard | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| Oznaka brenda skrivena ispod 360 px | mobile.css (359) | toolbar/ToolbarBehaviour.module.css (359) | isto | isto | isto | isto | isto | isto | isto | isto | |
| Dodirne mete najmanje 44 px | mobile.css:76 | prototype-look.css (coarse pointer), SidePanels.module.css | isto | isto | isto | isto | isto | isto | isto | isto | treba preglednik |
| prefers-reduced-motion i print | mobile.css (kraj) | prototype-look.css | isto | isto | isto | isto | isto | isto | isto | isto | |
| Prag telefona: 760 px | mobile.css:40 | layout-settings.ts BREAKPOINTS.phone = 760, work-experience.ts phone = 760 (popravljeno u ED-OGL-14) | isto | isto | isto | isto | isto | isto | isto | isto | popravljeno: prag 640 -> 760 |

Zbroj: 17 redaka; prag telefona popravljen (640 -> 760), ostalo "isto" po CSS-u; zavjesa je "namjerno drugačije" (packages/ui); ćelije s oznakom "treba preglednik" traže stvarni prikaz.

## Otvorena pitanja

- Odluka koordinatora: mobitel do 760 px i desni panel od 920 px. Prag telefona promijenjen u `layout-settings.ts` i `work-experience.ts` (koriste ga samo editor datoteke). Desni panel je u radnom prikazu već 920 (opći ovitak ostaje 1160).
- Snimke na 400 i 375 px s dodirom nisu napravljene (nema preglednika ni Playwrighta zbog diska).
