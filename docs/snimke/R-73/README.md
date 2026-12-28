# R-73 i R-203 · Zamjenski postupak na prikazu nastavnika

U oglednom predanom radu potpis potvrde još se izdaje. Ispod ispravne obavijesti o zabilježenoj predaji prethodno je stajala tvrdnja „Predaja nije dovršena”. Naslov sada glasi „Zamjenski postupak”. Poruka da stanje tog postupka trenutačno nije dostupno ostaje vidljiva i ima ulogu `status`.

Uzor je postojeći panel N-07 u ljusci aplikacije. Chromium, gustoća 2×, izmišljeni podaci, ugovorni primjer `ceka`. Dimenzije su mjerene u CSS pikselima. Usporedba je s istim stanjem na osnovi `ef9a969e`.

| Širina | Tema | Prije | Poslije | Širina naslova prije → poslije | Visina naslova prije → poslije | Visina panela prije → poslije |
| ---: | --- | --- | --- | ---: | ---: | ---: |
| 1440 | tamna | [snimka](prije/1440-dark.png) | [snimka](poslije/1440-dark.png) | 300.375 → 143.609375 | 17.25 → 17.25 | 94.5 → 94.5 |
| 1440 | svijetla | [snimka](prije/1440-light.png) | [snimka](poslije/1440-light.png) | 284.09375 → 136 | 17.25 → 17.25 | 94.5 → 94.5 |
| 1250 | tamna | [snimka](prije/1250-dark.png) | [snimka](poslije/1250-dark.png) | 300.375 → 143.609375 | 17.25 → 17.25 | 94.5 → 94.5 |
| 1250 | svijetla | [snimka](prije/1250-light.png) | [snimka](poslije/1250-light.png) | 284.09375 → 136 | 17.25 → 17.25 | 94.5 → 94.5 |
| 1050 | tamna | [snimka](prije/1050-dark.png) | [snimka](poslije/1050-dark.png) | 300.375 → 143.609375 | 17.25 → 17.25 | 94.5 → 94.5 |
| 1050 | svijetla | [snimka](prije/1050-light.png) | [snimka](poslije/1050-light.png) | 284.09375 → 136 | 17.25 → 17.25 | 94.5 → 94.5 |
| 400 | tamna | [snimka](prije/400-dark.png) | [snimka](poslije/400-dark.png) | 300.375 → 143.609375 | 17.25 → 17.25 | 114.75 → 114.75 |
| 400 | svijetla | [snimka](prije/400-light.png) | [snimka](poslije/400-light.png) | 284.09375 → 136 | 17.25 → 17.25 | 114.75 → 114.75 |
| 390 | tamna | [snimka](prije/390-dark.png) | [snimka](poslije/390-dark.png) | 300.375 → 143.609375 | 17.25 → 17.25 | 114.75 → 114.75 |
| 390 | svijetla | [snimka](prije/390-light.png) | [snimka](poslije/390-light.png) | 284.09375 → 136 | 17.25 → 17.25 | 114.75 → 114.75 |

Izračunati stilovi prije i poslije jednaki su na svakoj odgovarajućoj širini i temi. U tablici su veličina, težina i visina retka naslova te boje naslova, poruke i panela.

| Širina | Tema | Naslov | Boja naslova | Boja poruke | Pozadina panela |
| ---: | --- | --- | --- | --- | --- |
| 1440 | tamna | "Ductura Literata" 15px 500 17.25px | rgb(244, 242, 236) | rgb(196, 193, 185) | rgb(32, 33, 32) |
| 1440 | svijetla | "Ductura UI" 15px 500 17.25px | rgb(36, 36, 34) | rgb(85, 83, 77) | color(srgb 0.980392 0.976471 0.964706 / 0.78) |
| 1250 | tamna | "Ductura Literata" 15px 500 17.25px | rgb(244, 242, 236) | rgb(196, 193, 185) | rgb(32, 33, 32) |
| 1250 | svijetla | "Ductura UI" 15px 500 17.25px | rgb(36, 36, 34) | rgb(85, 83, 77) | color(srgb 0.980392 0.976471 0.964706 / 0.78) |
| 1050 | tamna | "Ductura Literata" 15px 500 17.25px | rgb(244, 242, 236) | rgb(196, 193, 185) | rgb(32, 33, 32) |
| 1050 | svijetla | "Ductura UI" 15px 500 17.25px | rgb(36, 36, 34) | rgb(85, 83, 77) | color(srgb 0.980392 0.976471 0.964706 / 0.78) |
| 400 | tamna | "Ductura Literata" 15px 500 17.25px | rgb(244, 242, 236) | rgb(196, 193, 185) | rgb(32, 33, 32) |
| 400 | svijetla | "Ductura UI" 15px 500 17.25px | rgb(36, 36, 34) | rgb(85, 83, 77) | color(srgb 0.980392 0.976471 0.964706 / 0.78) |
| 390 | tamna | "Ductura Literata" 15px 500 17.25px | rgb(244, 242, 236) | rgb(196, 193, 185) | rgb(32, 33, 32) |
| 390 | svijetla | "Ductura UI" 15px 500 17.25px | rgb(36, 36, 34) | rgb(85, 83, 77) | color(srgb 0.980392 0.976471 0.964706 / 0.78) |

Na svim širinama panel i stranica stanu u dostupnu širinu. U oba prikaza provjereni su Esc, ponovni dohvat tipkom Enter dok se potpis izdaje te klik nakon pogreške ili izostanka potvrde. Po uspješnom dohvaćanju potpisane potvrde panel nestaje i dostupan je PDF. Provjera axe iz projekta nije dala nalaza na ovim snimljenim stanjima.

Za izričito nedovršenu predaju komponentni test provjerava postojeće upozorenje i vrijeme zahtjeva. Ugovor o potvrdi trenutačno ne daje to stanje. Ova promjena ne pokreće zamjenski postupak i ne mijenja pravila predaje.
