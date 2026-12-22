# Provjera ED-OGL-13: ponašanje, animacije, prečaci i prijelazi

Izvor: `packages/app/public/ogledni-rad/`. Stupci tema/širina: tamna 1440, 1250, 1050, 400, pa svijetla 1440, 1250, 1050, 400. Prijelazi i animacije ne ovise o širini ni temi (vrijednosti nisu u temi), pa je jedan zaključak upisan u svih 8 ćelija; ponašanje se još treba vidjeti u pregledniku.

Oznake: I = isto, P = popravljeno (commit u izvješću), N = namjerno drugačije, B = treba preglednik.

| Stvar | Ogledni rad | Naš kod | T1440 | T1250 | T1050 | T400 | S1440 | S1250 | S1050 | S400 |
|---|---|---|---|---|---|---|---|---|---|---|
| Gumb: prijelaz .16s (background, color, opacity, border-color) | editor.css:27 | shell/ogl-base.css:37 | I | I | I | I | I | I | I | I |
| Mjerač: širina .2s | editor.css:95 | prototype-look.css:817 | P | P | P | P | P | P | P | P |
| Dijalog: otvaranje .15s ease-out, od opacity .4 i 7 px niže | editor.css:170-171 | ogl-dialog.module.css | popravljeno 9a980eaa (ED-OGL-11) | popravljeno 9a980eaa (ED-OGL-11) | popravljeno 9a980eaa (ED-OGL-11) | popravljeno 9a980eaa (ED-OGL-11) | popravljeno 9a980eaa (ED-OGL-11) | popravljeno 9a980eaa (ED-OGL-11) | popravljeno 9a980eaa (ED-OGL-11) | popravljeno 9a980eaa (ED-OGL-11) |
| Bočna ladica (drawer): nema animacije u oglednom | editor.css (nema) | nije mijenjano | I | I | I | I | I | I | I | I |
| Smanji pokrete: sve prijelaze i animacije gasi | mobile.css:50 | shell/ogl-base.css | P | P | P | P | P | P | P | P |
| Glatko pomicanje pri skoku (engine.js:45) uz reduced-motion | engine.js:45 | scroll-behavior gasi isti pravilo | I (B) | I (B) | I (B) | I (B) | I (B) | I (B) | I (B) | I (B) |
| Pločica na hover/fokus: fokusni prsten 2px | editor.css (:focus-visible) | ogl-base.css:22 | I | I | I | I | I | I | I | I |
| Prečac Ctrl+K naredbe | app.js:214 | commands/shortcuts.ts:15 (palette) | I | I | I | I | I | I | I | I |
| Prečac Ctrl+F traži | app.js:214 | commands/shortcuts.ts:17, EditorCommands.tsx:72 | I | I | I | I | I | I | I | I |
| Prečac Ctrl+S spremi kopiju | app.js:214,216 | nema; spremanje je naše | N: dira spremanje (zabrana naloga), otvoreno pitanje | N | N | N | N | N | N | N |
| Prečac Alt+M novi komentar | app.js:214 | commands/shortcuts.ts:11 (ED-OGL-3), uz Ctrl+Alt+M u toolbar-keys.ts:8 | I | I | I | I | I | I | I | I |
| Ctrl+Alt+M ostaje uz Alt+M | - | toolbar-keys.ts:8 | N: Word-ov prečac, već u opisima, izborniku i aria; Alt+M dodan kao dopuna, na Macu bez njega (Option+M tipka znak). Sukoba s hrvatskom tipkovnicom nema | N | N | N | N | N | N | N |
| Prečac Alt+F fokus | app.js:214 | commands/shortcuts.ts:12 (ED-OGL-3), uz Ctrl+. | I | I | I | I | I | I | I | I |
| Ctrl+Z, Y, B, I, U u listu | app.js:215 | motor, shortcut-definitions.ts:25-29 | I | I | I | I | I | I | I | I |
| Esc korak 1: zatvori dijalog/izbornik | app.js:212 | prirodni dialog i izbornici (EditorPageWork.tsx:345 ih ne dira) | I | I | I | I | I | I | I | I |
| Esc korak 2: sakrij oblačić | app.js:212 | SelectionBubbleHost.tsx:104 | I | I | I | I | I | I | I | I |
| Esc korak 3: izađi iz načina fokusa | app.js:212 | focus-mode.ts:22 | I | I | I | I | I | I | I | I |
| Esc korak 4: iz čitanja/mentora natrag u pisanje | app.js:212 | EditorPageWork.tsx:344-348 | I | I | I | I | I | I | I | I |
| Esc korak 5: blur uređivača | app.js:212 | nema | N: oblačić, nit i kartica komentara slušaju Esc a ne označe ga preuzetim, pa bi jedan Esc zatvorio i izbacio kursor; i bez tipkovničkog dobitka (Tab izlazi). 19. 12. | N | N | N | N | N | N | N |
| Esc u alatnoj traci vraća u tekst | (naše) | ToolbarBehaviour.tsx:398, EditorCommands.tsx:110 | I | I | I | I | I | I | I | I |
| @ i / na početku riječi otvaraju izbornik | app.js:219-221 | shortcut-definitions.ts:30-31; izgled ED-OGL-12 | (agent 12) | | | | | | | |
| Tab/Shift+Tab po ćelijama tablice | app.js:223-226 | table-grid.dom.test.ts:86-90 (testirano) | I | I | I | I | I | I | I | I |
| Ignoriranje tipki pri IME kompoziciji (isComposing) | app.js:204 | shortcuts.ts:6, focus-mode.ts:20 | I | I | I | I | I | I | I | I |
| Enter u dijalogu potvrđuje (osim polja pretrage) | app.js:206-209 | ED-OGL-11 (dijalozi) | (agent 11) | | | | | | | |
| Oblačić nad odabranim tekstom: prijelaz | editor.css (nema prijelaza) | SelectionBubbleHost | B | B | B | B | B | B | B | B |
| Obavijest (toast): prijelaz | editor.css (nema) | nije mijenjano | B | B | B | B | B | B | B | B |

Prečaci i Esc-lanac uspoređeni su čitanjem koda (bez preglednika); ponašanje u pregledniku (Esc korak 2 do 4) i dalje treba pogledati.

Otvoreno pitanje: Ctrl+S "spremi kopiju" iz oglednog rada dira spremanje, pa ga nisam dodavao.
