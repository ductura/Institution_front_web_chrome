# Što se čita dok traje provjera tablice

Prvi Enter na „Predaj rad” pokreće provjeru uređaja. U dijalogu nakon potvrde aplikacija opet provjerava uvjete za predaju. U oba je slučaja ranije pisalo „Predaja u tijeku…”. Sada piše „Provjeravam tablicu…”. Tek kada aplikacija pozove funkciju za predaju, najavljuje predaju u tijeku.

[Uzor četvrtog koraka i potvrde](../OS-3-predaja/README.md) ostaje isti. Snimke prikazuju isti ogledni rad „Troškovi školskog vrta” u verziji V3. Playwright je odgodio odgovor o sesiji zasebno u koraku i u dijalogu kako bi prikaz ostao vidljiv. Nijedan od snimljenih trenutaka ne uključuje zahtjev za predaju. Nakon otpuštanja druge provjere test bilježi jedan zahtjev s oglednim odgovorom.

Chromium, visina 900 CSS px. Dimenzije su prikazane u CSS pikselima. Gumb je zadržao veličinu slova 13,5 px i visinu retka 14,85 px. Na svim širinama provjereni su fokus, visina gumba od najmanje 44 px i izostanak vodoravnog preljeva stranice, dijaloga i gumba.

| Širina | Tema | Prikaz | Gumb prije → poslije | Dijalog prije → poslije | Snimke |
|---|---|---|---|---|---|
| 1440 | svijetla | korak | 137.2 × 44.0 → 165.9 × 44.0 | — | [prije](prije/korak-1440-light.png) [poslije](poslije/korak-1440-light.png) |
| 1440 | svijetla | dijalog | 137.2 × 44.0 → 165.9 × 44.0 | 480.0 × 208.0 → 480.0 × 208.0 | [prije](prije/dijalog-1440-light.png) [poslije](poslije/dijalog-1440-light.png) |
| 1250 | svijetla | korak | 137.2 × 44.0 → 165.9 × 44.0 | — | [prije](prije/korak-1250-light.png) [poslije](poslije/korak-1250-light.png) |
| 1250 | svijetla | dijalog | 137.2 × 44.0 → 165.9 × 44.0 | 480.0 × 208.0 → 480.0 × 208.0 | [prije](prije/dijalog-1250-light.png) [poslije](poslije/dijalog-1250-light.png) |
| 1050 | svijetla | korak | 137.2 × 44.0 → 165.9 × 44.0 | — | [prije](prije/korak-1050-light.png) [poslije](poslije/korak-1050-light.png) |
| 1050 | svijetla | dijalog | 137.2 × 44.0 → 165.9 × 44.0 | 480.0 × 208.0 → 480.0 × 208.0 | [prije](prije/dijalog-1050-light.png) [poslije](poslije/dijalog-1050-light.png) |
| 400 | svijetla | korak | 190.0 × 44.0 → 190.0 × 44.0 | — | [prije](prije/korak-400-light.png) [poslije](poslije/korak-400-light.png) |
| 400 | svijetla | dijalog | 334.0 × 44.0 → 334.0 × 44.0 | 368.0 × 260.0 → 368.0 × 260.0 | [prije](prije/dijalog-400-light.png) [poslije](poslije/dijalog-400-light.png) |
| 390 | svijetla | korak | 185.0 × 44.0 → 185.0 × 44.0 | — | [prije](prije/korak-390-light.png) [poslije](poslije/korak-390-light.png) |
| 390 | svijetla | dijalog | 324.0 × 44.0 → 324.0 × 44.0 | 358.0 × 280.2 → 358.0 × 280.2 | [prije](prije/dijalog-390-light.png) [poslije](poslije/dijalog-390-light.png) |
| 360 | svijetla | korak | 170.0 × 44.0 → 170.0 × 44.0 | — | [prije](prije/korak-360-light.png) [poslije](poslije/korak-360-light.png) |
| 360 | svijetla | dijalog | 294.0 × 44.0 → 294.0 × 44.0 | 328.0 × 300.5 → 328.0 × 300.5 | [prije](prije/dijalog-360-light.png) [poslije](poslije/dijalog-360-light.png) |
| 1440 | tamna | korak | 137.2 × 44.0 → 165.9 × 44.0 | — | [prije](prije/korak-1440-dark.png) [poslije](poslije/korak-1440-dark.png) |
| 1440 | tamna | dijalog | 137.2 × 44.0 → 165.9 × 44.0 | 480.0 × 208.0 → 480.0 × 208.0 | [prije](prije/dijalog-1440-dark.png) [poslije](poslije/dijalog-1440-dark.png) |
| 1250 | tamna | korak | 137.2 × 44.0 → 165.9 × 44.0 | — | [prije](prije/korak-1250-dark.png) [poslije](poslije/korak-1250-dark.png) |
| 1250 | tamna | dijalog | 137.2 × 44.0 → 165.9 × 44.0 | 480.0 × 208.0 → 480.0 × 208.0 | [prije](prije/dijalog-1250-dark.png) [poslije](poslije/dijalog-1250-dark.png) |
| 1050 | tamna | korak | 137.2 × 44.0 → 165.9 × 44.0 | — | [prije](prije/korak-1050-dark.png) [poslije](poslije/korak-1050-dark.png) |
| 1050 | tamna | dijalog | 137.2 × 44.0 → 165.9 × 44.0 | 480.0 × 208.0 → 480.0 × 208.0 | [prije](prije/dijalog-1050-dark.png) [poslije](poslije/dijalog-1050-dark.png) |
| 400 | tamna | korak | 190.0 × 44.0 → 190.0 × 44.0 | — | [prije](prije/korak-400-dark.png) [poslije](poslije/korak-400-dark.png) |
| 400 | tamna | dijalog | 334.0 × 44.0 → 334.0 × 44.0 | 368.0 × 260.0 → 368.0 × 260.0 | [prije](prije/dijalog-400-dark.png) [poslije](poslije/dijalog-400-dark.png) |
| 390 | tamna | korak | 185.0 × 44.0 → 185.0 × 44.0 | — | [prije](prije/korak-390-dark.png) [poslije](poslije/korak-390-dark.png) |
| 390 | tamna | dijalog | 324.0 × 44.0 → 324.0 × 44.0 | 358.0 × 280.2 → 358.0 × 280.2 | [prije](prije/dijalog-390-dark.png) [poslije](poslije/dijalog-390-dark.png) |
| 360 | tamna | korak | 170.0 × 44.0 → 170.0 × 44.0 | — | [prije](prije/korak-360-dark.png) [poslije](poslije/korak-360-dark.png) |
| 360 | tamna | dijalog | 294.0 × 44.0 → 294.0 × 44.0 | 328.0 × 300.5 → 328.0 × 300.5 | [prije](prije/dijalog-360-dark.png) [poslije](poslije/dijalog-360-dark.png) |
