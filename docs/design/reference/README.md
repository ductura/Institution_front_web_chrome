# docs/design/reference

Odobrene referentne slike ekrana koji su spojeni u ovom repou. Vlasnik je 25. 11. 2026. odlučio da referentne slike idu u novi repo; uz njih ih čita `packages/app/e2e/reference-report` (DAN-1565).

| Mapa | Ekrani | Izvor |
| --- | --- | --- |
| `m2-student-reference/` | S-01 do S-05 | Ductus `docs/design/ductura/m2-student-reference` |
| `m2-nastavnik-reference/` | N-01 do N-04, N-16 | Ductus `docs/design/ductura/m2-nastavnik-reference` |

Obje mape su preslika bajt po bajt s Ductus commita `341aec36209987891f46b541391ee6074a17b83a`, zajedno s `README.md` i `SHA256SUMS`. Ovdje se ne uređuju: promjena reference traži novu odluku vlasnika (Ductus `docs/SESSIONS.md` §6).

Preseljene su samo mape čiji su ekrani ovdje spojeni. Ostale referentne mape (oko 65 MB) ostaju u Ductusu i sele se kad se njihovi ekrani spoje.

## Aktualni tekst studentske obavijesti

Prema zadatku vlasnika od 14. prosinca 2026., aktualni tekst o rubrici i radnoj ocjeni nalazi se u [aktivnom studentskom prototipu](../../prototip/Ductura_student.html) i [inventaru](../../prototip/INVENTAR-student.md). Povijesni `m2-student-reference/upis-obavijest.html` i njegove snimke čuvaju raniji prikaz; njihove tvrdnje o nedostupnosti rubrike i objave ocjena nisu važeći tekst aplikacije. Ugovor i pravila potvrđivanja opisani su u [bilješci o usklađivanju](../../nalazi/studentska-obavijest-radne-ocjene.md).
