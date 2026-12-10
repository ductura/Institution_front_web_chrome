/**
 * PROC-DODATAK-LO: texts of the Ductura extension for LibreOffice Writer. The build
 * (scripts/build_oxt.py) writes them into the .oxt as tekstovi.json, which the Python
 * code reads by key; this file is the only source, read by the forbidden terms scanner.
 * Flat keys and plain strings only: {dokument} is the one placeholder.
 */
export const dodatakLibreofficeMessages = {
  "naslov": "Ductura",
  "opis":
    "Proširenje povezuje jedan dokument u programu Writer s radom u Ducturi. Ductura od tog dokumenta prima snimke cijelog teksta i duljinu svakog lijepljenja, označene kao tekst pisan izvan Ducture. Ništa drugo se ne šalje: ni pritisnute tipke, ni sadržaj međuspremnika, ni drugi dokumenti, programi, zaslon ili kamera. Sve poslano vidite uz rad u Ducturi, a vezu prekidate klikom na pokazatelj u alatnoj traci.",
  "stanje.nepovezano": "Ductura: nije povezano",
  "stanje.povezano": "Ductura: povezano",
  "stanje.ceka": "Ductura: povezano, slanje čeka vezu s Ducturom",
  "stanje.predugo": "Ductura: povezano, tekst je predug za snimku",
  "stanje.drugiDokument": "Ductura: povezan je drugi dokument",
  "stanje.prekinuto": "Ductura: veza je prekinuta",
  "uparivanje.naslov": "Poveži dokument s Ducturom",
  "uparivanje.objasnjenje":
    "Upišite kod koji vam je Ductura prikazala uz rad. Povezuje se samo ovaj dokument. Ductura od njega prima snimke cijelog teksta (svake dvije minute ako se tekst promijenio i pri svakom spremanju datoteke) i duljinu svakog lijepljenja. Ništa drugo se ne šalje: ni pritisnute tipke, ni sadržaj međuspremnika, ni drugi dokumenti i programi. Sve što pošaljete vidite uz rad u Ducturi i vezu možete prekinuti kad god želite.",
  "uparivanje.kod": "Kod iz Ducture",
  "uparivanje.adresa": "Adresa Ducture",
  "uparivanje.potvrdi": "Poveži",
  "uparivanje.odustani": "Odustani",
  "uparivanje.neispravanKod": "Kod ima 8 znakova, slova i brojke. Provjerite ga i upišite ponovno.",
  "uparivanje.neispravnaAdresa":
    "Adresa Ducture mora počinjati s https://. Adresa s http:// dopuštena je samo za ovo računalo (localhost).",
  "uparivanje.nepoznatKod":
    "Ductura ne prepoznaje taj kod. Kod vrijedi 10 minuta i samo jednom. Zatražite novi kod uz rad u Ducturi.",
  "uparivanje.nedostupno": "Ductura trenutačno ne odgovara. Pokušajte ponovno za nekoliko minuta.",
  "uparivanje.prebrzo": "Previše pokušaja u kratkom vremenu. Pričekajte minutu i pokušajte ponovno.",
  "uparivanje.odbijeno": "Ductura nije prihvatila povezivanje. Zatražite novi kod uz rad i pokušajte ponovno.",
  "uparivanje.uspjeh":
    "Dokument {dokument} je povezan s Ducturom. Stanje veze vidite u alatnoj traci, a vezu prekidate klikom na nju.",
  "uparivanje.vecPovezan": "S Ducturom je već povezan dokument {dokument}. Prvo prekinite tu vezu.",
  "prekid.pitanje":
    "Prekinuti vezu dokumenta {dokument} s Ducturom? Proširenje odmah prestaje slati. Ono što je već poslano ostaje uz rad u Ducturi. Vezu prekinite i uz rad u Ducturi, kako bi istekla i na poslužitelju.",
  "prekid.gotovo": "Veza je prekinuta. Proširenje više ništa ne šalje iz ovog dokumenta.",
  "prekid.izDucture":
    "Veza je prekinuta u Ducturi i proširenje više ništa ne šalje. Za novu vezu zatražite kod uz rad u Ducturi.",
  "dokument.bezNaziva": "bez naziva",
} as const;

export type DodatakLibreofficeKey = keyof typeof dodatakLibreofficeMessages;
