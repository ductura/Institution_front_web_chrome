# NF-3 PR-18, sažetak procesa na potvrdi predaje

Student je na potvrdi tipkom Enter otvorio „Sažetak procesa” dok odgovor još nije stigao. Prije izmjene Chromium je isprva fokusirao naslov. Pri dolasku sadržaja naslov je zamijenjen i fokus se izgubio u svih 12 prikaza. Na užim zaslonima ljepljivo je zaglavlje zaklanjalo naslov već pri otvaranju, a nakon učitavanja naslov je završio iznad zaslona.

Nakon izmjene fokus ostaje na istom naslovu dok se sažetak učitava. Ako student odabere drugu kontrolu, ona zadržava fokus. Pri ponovnom pokušaju nakon greške tipka nestaje, a fokus se prije toga vraća na naslov.

## Usporedba

Chromium u studentskoj ljusci koristi izmišljenu potvrdu iz scenarija „puno” i odgođeni odgovor poslužitelja u simulaciji. Gustoća je dva piksela po CSS pikselu. Vrijednosti položaja označuju udaljenost vrha naslova od vrha zaslona u CSS pikselima. Negativna vrijednost znači da je početak naslova iznad zaslona. Prvi broj je prije izmjene, drugi poslije nje. Na 360 px dodatno su snimljena oba stanja tijekom čekanja.

| Širina | Tema | Veličina i debljina slova | Položaj tijekom čekanja | Položaj po primitku | Gotov sažetak | Tijekom čekanja |
|---|---|---|---|---|---|---|
| 360 | svijetla | 19px / 600 | -0,5 / 302,5 | -1116,5 / 302,5 | [prije](prije-360-light.png) i [poslije](poslije-360-light.png) | [prije](prije-360-light-loading.png) i [poslije](poslije-360-light-loading.png) |
| 360 | tamna | 19px / 600 | -0,5 / 302,5 | -1116,5 / 302,5 | [prije](prije-360-dark.png) i [poslije](poslije-360-dark.png) | [prije](prije-360-dark-loading.png) i [poslije](poslije-360-dark-loading.png) |
| 390 | svijetla | 19px / 600 | -0,3 / 324,7 | -1075,3 / 324,7 | [prije](prije-390-light.png) i [poslije](poslije-390-light.png) | — |
| 390 | tamna | 19px / 600 | -0,3 / 324,7 | -1075,3 / 324,7 | [prije](prije-390-dark.png) i [poslije](poslije-390-dark.png) | — |
| 400 | svijetla | 19px / 600 | 0,1 / 325,1 | -1075,9 / 325,1 | [prije](prije-400-light.png) i [poslije](poslije-400-light.png) | — |
| 400 | tamna | 19px / 600 | 0,1 / 325,1 | -1075,9 / 325,1 | [prije](prije-400-dark.png) i [poslije](poslije-400-dark.png) | — |
| 1050 | svijetla | 19px / 600 | 98,0 / 383,0 | 98,0 / 383,0 | [prije](prije-1050-light.png) i [poslije](poslije-1050-light.png) | — |
| 1050 | tamna | 19px / 600 | 98,0 / 383,0 | 98,0 / 383,0 | [prije](prije-1050-dark.png) i [poslije](poslije-1050-dark.png) | — |
| 1250 | svijetla | 19px / 600 | 98,2 / 382,2 | 98,2 / 382,2 | [prije](prije-1250-light.png) i [poslije](poslije-1250-light.png) | — |
| 1250 | tamna | 19px / 600 | 98,2 / 382,2 | 98,2 / 382,2 | [prije](prije-1250-dark.png) i [poslije](poslije-1250-dark.png) | — |
| 1440 | svijetla | 19px / 600 | 98,2 / 382,2 | 98,2 / 382,2 | [prije](prije-1440-light.png) i [poslije](poslije-1440-light.png) | — |
| 1440 | tamna | 19px / 600 | 98,2 / 382,2 | 98,2 / 382,2 | [prije](prije-1440-dark.png) i [poslije](poslije-1440-dark.png) | — |

## Odnos prema postojećem prikazu

Uzor je postojeći naslov „Sažetak procesa” u komponenti FlowPart. U svih 12 parova zadržani su oblik, dimenzije i boja naslova. Nema vodoravnog preljeva. Promijenjen je položaj na zaslonu pri otvaranju tipkom. Snimke prikazuju zajedničke izgradnje val78 i val82 s drugim izmjenama izvan obrađenih datoteka.

| Mjerenje | Prije | Poslije |
|---|---|---|
| Pismo i boja u svijetloj temi | Ductura UI, #242422 | Ductura UI, #242422 |
| Pismo i boja u tamnoj temi | Ductura Literata, #faf9f5 | Ductura Literata, #faf9f5 |
| Veličina, debljina, prored | 19 px, 600, 23,75 px | 19 px, 600, 23,75 px |
| Aktivni element nakon odgovora | BODY | H2 s oznakom sb-sum-h |

U primjeru na 360 px ljepljivo zaglavlje završava na 53 px. Prije promjene na mjestu sredine naslova nalazila se poveznica iz zaglavlja. Nakon izmjene vrh naslova je na 302,5 px i sva su slova vidljiva. Donji desni kut pravokutnika izlazi iz zaobljenog ruba samog naslova. Provjerena je vidljivost svakog pojedinog slova.

Fokus je utvrđen očitanjem aktivnog elementa i identiteta naslova tijekom i nakon učitavanja. Naslov nema poseban vidljivi obrub u ovom uzorku. Snimka sama ne potvrđuje položaj fokusa.

## Otvaranje sažetka uz čitač ekrana

U prethodnoj inačici čitač ekrana Orca nakon najave naslova vratio bi fokus na poveznicu za zatvaranje. Nativni gumb za istu radnju zadržava postojeći naziv i stanje proširenosti. Na izgradnji val82 provjereno je otvaranje tipkama Enter i razmaka. Fokus ostaje na naslovu do pritiska tipke Tab, kada čitač najavljuje prvu sesiju. Uspješan ponovni pokušaj daje jednak rezultat.

Gumb ima jednak položaj, veličinu i stil kao prethodna poveznica. Chromium unutar gumba okomito centrira natpis „Zatvori sažetak procesa”. Na širinama 360, 390 i 400 px vrh natpisa je 8,53 px niže u kontroli visine 44 px. Na 1050, 1250 i 1440 px razlika je 3,53 px u kontroli visine 34 px. Mjerenje se odnosi na natpis, položaj naslova ostaje jednak.

Snimke nakon izmjene prikazuju zajedničku izgradnju val82. U kontrolnom pokusu unutar iste izgradnje samo je gumb zamijenjen prijašnjom poveznicom u testnoj kartici. Svih 14 snimki te kontrole podudaralo se bajt po bajt s prethodnim snimkama iz val79. Izmjene ostalih dijelova aplikacije u val82 nisu promijenile taj prikaz.
