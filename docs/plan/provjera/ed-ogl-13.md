# Provjera ED-OGL-13: ponašanje, animacije, prečaci i prijelazi

Izvor: `packages/app/public/ogledni-rad/`. Stupci tema/širina: tamna 1440, 1250, 1050, 400, pa svijetla 1440, 1250, 1050, 400. Prijelazi i animacije ne ovise o širini ni temi (vrijednosti nisu u temi), pa je jedan zaključak upisan u svih 8 ćelija; ponašanje se još treba vidjeti u pregledniku.

Oznake: I = isto, P = popravljeno (commit u izvješću), N = namjerno drugačije, B = treba preglednik.

| Stvar | Ogledni rad | Naš kod | T1440 | T1250 | T1050 | T400 | S1440 | S1250 | S1050 | S400 |
|---|---|---|---|---|---|---|---|---|---|---|
| Gumb: prijelaz .16s (background, color, opacity, border-color) | editor.css:27 | shell/ogl-base.css:37 | I | I | I | I | I | I | I | I |
| Mjerač: širina .2s | editor.css:95 | prototype-look.css:817 | P | P | P | P | P | P | P | P |
| Dijalog: otvaranje .15s ease-out, od opacity .4 i 7 px niže | editor.css:170-171 | shell/ogl-base.css (ogl-open) | P (B) | P (B) | P (B) | P (B) | P (B) | P (B) | P (B) | P (B) |
| Bočna ladica (drawer): nema animacije u oglednom | editor.css (nema) | isključena iz ogl-open | I | I | I | I | I | I | I | I |
| Smanji pokrete: sve prijelaze i animacije gasi | mobile.css:50 | shell/ogl-base.css | P | P | P | P | P | P | P | P |
| Glatko pomicanje pri skoku (engine.js:45) uz reduced-motion | engine.js:45 | scroll-behavior gasi isti pravilo | I (B) | I (B) | I (B) | I (B) | I (B) | I (B) | I (B) | I (B) |
| Pločica na hover/fokus: fokusni prsten 2px | editor.css (:focus-visible) | ogl-base.css:22 | I | I | I | I | I | I | I | I |
| Prečac Ctrl+K naredbe | app.js:214 | provjeriti | B | B | B | B | B | B | B | B |
| Prečac Ctrl+F traži | app.js:214 | provjeriti | B | B | B | B | B | B | B | B |
| Prečac Ctrl+S spremi kopiju | app.js:214,216 | naše spremanje | N: spremanje je naše | N | N | N | N | N | N | N |
| Prečac Alt+M novi komentar | app.js:214 | toolbar-keys.ts:8 je Ctrl+Alt+M | N: Word dogovor, Alt+M u Windowsu kolidira | N | N | N | N | N | N | N |
| Prečac Alt+F fokus | app.js:214 | provjeriti | B | B | B | B | B | B | B | B |
| Ctrl+Z, Y, B, I, U u listu | app.js:215 | motor (ProseMirror) | I | I | I | I | I | I | I | I |
| Esc: preklop (preklop, oblačić, fokus, način, blur) | app.js:211-212 | razasuto po hostovima | B | B | B | B | B | B | B | B |
| @ i / na početku riječi otvaraju izbornik | app.js:219-221 | ED-OGL-12 | (agent 12) | | | | | | | |
| Tab/Shift+Tab po ćelijama tablice | app.js:223-226 | provjeriti | B | B | B | B | B | B | B | B |
| Enter u dijalogu potvrđuje (osim polja pretrage) | app.js:206-209 | ED-OGL-11 (dijalozi) | (agent 11) | | | | | | | |
| Oblačić nad odabranim tekstom: prijelaz | editor.css (nema prijelaza) | SelectionBubbleHost | B | B | B | B | B | B | B | B |
| Obavijest (toast): prijelaz | editor.css (nema) | nije mijenjano | B | B | B | B | B | B | B | B |

Otvorena pitanja: prečaci Ctrl+K, Ctrl+F, Alt+F, Esc-lanac i Tab u tablici nisu uspoređeni bez preglednika.
