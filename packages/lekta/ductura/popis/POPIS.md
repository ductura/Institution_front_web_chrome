# Lekta ima, Ductura ne koristi

Lekta `4931ad6a50b1`. Ovu datoteku zapisuje `scripts/lekta-popis.mjs`; ne uređuje se rukom. Opisi su u `opisi.json`.

## Bez opisa

Novi moduli koje treba opisati u `opisi.json`.

- `src/import/document-import.ts`
- `src/import/latex-preamble.ts`
- `src/import/odt/convert.ts`
- `src/import/odt/drawing.ts`
- `src/import/odt/index.ts`
- `src/import/odt/math.ts`
- `src/import/odt/numbering.ts`
- `src/import/odt/package.ts`
- `src/import/odt/pages.ts`
- `src/import/odt/reader.ts`
- `src/import/odt/styles.ts`
- `src/import/pdf/citac.ts`
- `src/import/pdf/docx.ts`
- `src/import/pdf/fontovi.ts`
- `src/import/pdf/index.ts`
- `src/import/pdf/nemjerljivo.ts`
- `src/import/pdf/pdf-uvoz-client.ts`
- `src/import/pdf/pdf-uvoz.worker.ts`
- `src/import/pdf/pdfjs.ts`
- `src/import/pdf/raspored.ts`
- `src/import/pdf/retci.ts`
- `src/import/pdf/tablice.ts`
- `src/import/pdf/tipovi.ts`
- `src/import/upload-format.ts`

## Za uvesti (13)

Redom po koristi za studenta, zatim po trudu.

| Što radi | Gdje bi bilo u Ducturi | Korist | Trud | Zadatak | Moduli |
| --- | --- | --- | --- | --- | --- |
| Provjerava postoji li navedeni izvor i nadopunjuje zapis iz Crossrefa | Literatura; danas pita Ducturin poslužitelj, usporediti pravila podudaranja | velika | srednji | DAN-1641 | `src/citations/verify-existence.ts`, `src/citations/crossref-text.ts`, `src/citations/bibliography-enrichment.ts` |
| Provjerava domaće izvore u Hrčku i Dabru | Literatura; čeka rutu na poslužitelju | velika | velik | DAN-1641 | `src/citations/corpus-verify.ts`, `src/report/source-check-client.ts`, `src/report/source-check-parse.ts` |
| Za svaki nalaz kaže gdje vrijedi: svaka stranica, naslovnica, fusnote, literatura | Provjeri rad i Izvještaj | srednja | mali | DAN-1667 | `src/scoring/finding-scope-map.ts` |
| Odmah nakon odabira prepoznaje oštećenu ili preveliku datoteku i čita broj riječi i stranica | uvoz i Lektine stranice | srednja | mali | DAN-1668 | `src/docx/intake-gate.ts`, `src/docx/quick-stats.ts`, `src/analysis/memory-budget.ts` |
| Predlošci izjave o izvornosti po fakultetu i razini | alat Izjava; poslužitelj ih već dobiva iz istog izdanja | srednja | mali | DAN-1635 | `src/declarations/` |
| Izrada .docx datoteke za naslovnicu, izjavu i literaturu | Lektini alati, gumb za preuzimanje Worda | srednja | mali | DAN-1635 | `src/docx/docx-writer.ts` |
| Pregled završnog PDF-a: PDF/A, A4, fontovi, šifriranje, pretraživost | priprema predaje; usporediti s provjerom na poslužitelju | srednja | srednji | DAN-1666 | `src/pdf/pdf-preflight.ts` |
| Pisani recept popravka: što se mijenja, na koju vrijednost i iz kojeg pravila | stranica Popravak, prije potvrde | srednja | srednji | DAN-1665 | `src/repair/recipe.ts` |
| Potvrđeni rokovi predaje i obrane te popis obveza (FPZG) | rokovi studenta | srednja | velik | DAN-1650 | `src/submission/` |
| Rad s označenim nalazima i traka koja pokazuje u kojem su dijelu | Izvještaj | srednja | velik | DAN-1670 | `src/preview/`, `src/results/document-dna-model.ts` |
| Napomena za program kojem fakultet ne propisuje pravila: provjera je tada samo opća | ondje gdje student vidi profil po kojem se rad provjerava | mala | mali | DAN-1672 | `src/profiles/program-notes.ts` |
| Prikaz naslovnice kao lista papira | alat Naslovnica | mala | mali | DAN-1635 | `src/title-pages/render-sheet.ts` |
| Pravopis cijelog rada kao dio Lektina izvještaja | Izvještaj; editor već ima pravopis uživo s istim rječnikom | mala | srednji | DAN-1658 | `src/audits/spellcheck-hr.ts`, `src/audits/spellcheck-lekta.ts`, `src/audits/spellcheck-runner.ts` |

## Ne prenosi se (16)

| Što je | Razlog | Modula | Moduli |
| --- | --- | --- | --- |
| Ducturine zamjene za Lektinu mrežu i zadani pravopis | Namjerno se ne pozivaju: paket nema mrežu (README, Prilagodbe). | 3 | `src/audits/spellcheck-default-loader.ts`, `src/config/deployment.ts`, `src/config/network.ts` |
| Dopune hrvatskog rječnika | Već su u paketu, u `dict/hr-dopune.ts`. | 1 | `src/audits/hr-dict/hr-dopune.ts` |
| Ulaz za Lektine testove i gradnju | Razvojni alat, student ga ne vidi. | 3 | `src/analysis/golden-entry.ts`, `src/build/` |
| Izrada, provjera i verifikacija pravila fakulteta | Rad na pravilima ostaje u Lekti; Ductura dobiva gotova pravila. Nacrti i registar izvora se ne prenose. | 37 | `src/profiles/drafts-merge.ts`, `src/profiles/drafts-runtime.ts`, `src/profiles/ensure-current-rules.ts`, `src/profiles/evidence-projection.ts`, `src/profiles/profile-fingerprint.ts`, `src/profiles/profile-rules-contract.ts`, `src/profiles/profile-rules-local.ts`, `src/profiles/profile-schema.ts`, `src/profiles/profile-validator.ts`, `src/profiles/rule-compiler.ts`, `src/profiles/academic-year.ts`, `src/profiles/advisory-demotion.ts`, `src/verification/`, `src/programs/`, `src/coverage/` |
| Potpisani ugovor i pokretač plaćenog popravka | Naplata i Supabase; Ductura popravlja na uređaju. | 25 | `src/repair/contract/`, `src/repair/local-runner/`, `src/repair/param-authority.ts`, `src/report/repair-contract.ts`, `src/report/local-repair-runner-download.ts` |
| Tok plaćenog popravka u Lektinu sučelju | Vezano uz slanje rada na Lektin poslužitelj i cijenu. | 4 | `src/repair/recovery-policy.ts`, `src/repair/repair-surface.ts`, `src/repair/workflow-controller.ts`, `src/repair/repair-pricing.ts` |
| Lektine stranice besplatnih alata i njihovi tipovi | Ductura ima svoju stranicu nad istim modulima; `template-schema` su samo tipovi. | 13 | `src/title-pages/template-schema.ts`, `src/title-pages/title-page-params.ts`, `src/title-pages/title-page-web.ts`, `src/tools/draft-share.ts`, `src/tools/faculty-context.ts`, `src/tools/hr-date.ts`, `src/tools/tool-analytics.ts`, `src/tools/tool-ui.ts`, `src/tools/citat-page.ts`, `src/tools/izjava-page.ts`, `src/tools/kartice-page.ts`, `src/tools/literatura-page.ts`, `src/tools/naslovnica-page.ts` |
| Lektino sučelje, stranice i katalog ponude | Ductura ima vlastito sučelje; iz Lekte se uzima samo logika. | 181 | `src/ui/`, `src/routes/`, `src/shared/`, `src/demo/`, `src/waitlist/`, `src/catalog/`, `src/config/` |
| Administracija, analitika, prijava, pravni tekstovi i preporuke | Naplata i Supabase; prijava u Ducturu je samo AAI@EduHr. | 43 | `src/admin/`, `src/analytics/`, `src/auth/`, `src/legal/`, `src/referral/` |
| Naplata, slotovi i slanje na Lektin poslužitelj | Naplata i Supabase. Korisne iznimke imaju svoj redak. | 28 | `src/report/` |
| Spremanje rada u Lektinu pregledniku | Ductura rad čuva svojim putem, uz evidenciju. | 4 | `src/session/` |
| Pristup pohrani preglednika | Ne prenosi se spremanje izvan Ducturina puta. | 1 | `src/shared/browser-storage.ts` |
| Veza s Katedrom i plaćene provjere na poslužitelju | Katedra se ne prenosi; tekst rada ostaje na uređaju. Usporedbu sa source-check i integrity-check vodi DAN-1632. | 17 | `src/integration/`, `src/integrations/`, `src/integrity/`, `src/preflight/` |
| Oglednik i prepoznavanje fakulteta za mjerenje kvalitete | Radi nad stvarnim radovima; ne prenosi se. | 14 | `src/corpus/` |
| Obrada datoteke na Lektinu poslužitelju | Služi naplati popravka; popravak u Ducturi radi nad `repair/apply-fixers`. | 2 | `src/docx/docx-rewriter.ts`, `src/fingerprint/extract-from-docx.ts` |
| Tipovi jezgre | Ductura od tipova preuzima samo opis. | 1 | `src/core/types.ts` |
