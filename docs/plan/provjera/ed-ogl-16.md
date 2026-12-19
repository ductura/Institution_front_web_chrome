# ED-OGL-16: bočni paneli (Izvori, Pregled, Rad, Pomoćnik)

Ogledni rad: `packages/app/public/ogledni-rad/`. Mentor je gotov (ED-OGL-5). Ćelije: dT/dS = tamna/svijetla tema, uz širine 1440, 1250, 1050, 400. "treba preglednik" = brojke iz CSS-a sam usporedio, piksele i izračunate stilove provjerava lab-editor.
Sve tri ćelije po temi koje ovise samo o bojama dijele izvor (tokeni editora), pa je stupac tema isti ako je stupac širina isti; ovdje je zbog toga jedan redak po stvari, a ćelije su zapisane u skupinama "dT/dS x 1440/1250/1050/400".

| stvar | ogledni rad | naš kod | 8 ćelija (dT 1440, 1250, 1050, 400; dS isto) |
|---|---|---|---|
| Okvir panela (#right, boja, pozicija) | editor.css:63 | right-panel.css | isto za svih 8 (brojke) |
| Pad sadržaja `19px var(--pad) 24px`, `--pad` clamp(14px,1.35vw,25px) | editor.css:23,145 | right-panel.css `.right-tabs__panel`, `--mentor-pad` | isto za svih 8 (brojke) |
| Traka kartica 65px, crta, razmak 5px | editor.css:144 | right-panel.css `.right-tabs__list` | isto za svih 8 (brojke) |
| Naslov panela `.rightScroll h3` 600 1.18rem/1.2, -.025em | editor.css:146 | Panels.module.css `.titleRow h3`; SidePanels.module.css `.label` (Upute/Rad) | `.titleRow` isto; `.label` popravljeno (ova promjena: bio 12px ink-3) |
| `.stack` razmak 9, margina 15px 0 | editor.css:190 | Panels.module.css `.stack` | isto za svih 8 (brojke) |
| `.infoBox` 15px 16px, radijus 13, margina 10px 0 14px | editor.css:152,188 | Panels.module.css `.infoBox` | isto za svih 8 (brojke) |
| `.entry` 13px 6px, gap 13, b .94rem/540 | editor.css:192-194 | Panels.module.css `.entry`; SidePanels.tsx `stageItem` (Rad) | isto za svih 8 (brojke) |
| `.innerTitle` 500 1.28rem/1.28 serif, margina 17px 0 | editor.css:195 | Panels.module.css `.innerTitle` | isto za svih 8 (brojke) |
| `.note`, `.empty` | editor.css:38,177,197 | Panels.module.css `.note`, `.empty` | isto za svih 8 (brojke) |
| `.row` 42px, .912rem/460; `.quiet` 39px, .86rem/550 | editor.css:45,49,83 | Panels.module.css `.row`, `.quiet` | isto za svih 8 (brojke) |
| Izvori: kartica `.sources .source` (gap 13, 15px 16px, radijus 13, h4 margina 6px 0, p .9rem/1.5) | editor.css:152-153,189 | SourceList.module.css `.sources`, `.source` | isto za svih 8 (brojke) |
| Izvori: "Umetni navod" i "Detalji" u retku | workspace.js:221-225 | SourceList.tsx `QuietButton` x2 | isto za svih 8 (brojke) |
| Izvori: prazno stanje "Još nema spremljenih izvora." | workspace.js:225 | SourceList.tsx `emptyText` | isto za svih 8 (brojke) |
| Pregled: početni popis alata (`Provjera`) u `[data-ogl]` | faculties.js checkPane | PregledGroup.tsx, ProvjeraHome.tsx | treba preglednik (izračunati stilovi ne uspoređeni) |
| Rad: `titleRow`, `.innerTitle`, `entry` retci | workspace.js:226-229 | SidePanels.tsx WorkPanel (`part` + `Entry`) | naslov dijela popravljen; ostalo treba preglednik |
| Pomoćnik: `titleRow`, infoBox, note, `commandRow` | workspace.js:230-232, tools.js:7 | AssistantGuidance.tsx, AssistCards.tsx | treba preglednik |
| `.panelFoot` samo u Mentoru | workspace.js:184-193 | `.mentor-tab__foot`; `rightFooter` ostaje samo ako ga domaćin zada | isto (ostala tri panela ga ne crtaju, domaćin ne zadaje podnožje za njih) |
| Prijelazi `.16s` na gumbima | editor.css:27 | prototype-look.css | treba preglednik |

Otvorena pitanja: Upute (`InstructionsPanel`) i dalje koriste vlastiti `.panel` 12px, a ogledni nema "Upute" panel osim `infoBox` "Uputa nastavnika" u Pomoćniku; nije dirano. Ništa od predaje, evidencije, prava ni sheme nije mijenjano.
