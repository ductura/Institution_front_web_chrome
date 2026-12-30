// EF-187/188. One description per measure shared by both readers.
// A student's own requests, attached conversations and transfers are different measures.
export const summaryMeasures = {
  period: "Razdoblje seže od početka prve do kraja posljednje zabilježene sesije. Pisanje nije nužno trajalo cijelo to vrijeme.",
  sessions: "Sesija okuplja promjene prema razmaku između njih. Broj sesija ne mjeri trud.",
  versions: "Broje se dohvaćeni zapisi o verzijama s poslužitelja. Radna i predana verzija mogu imati isti broj.",
  submissions: "Prikazane su dohvaćene predane verzije, po jedna za svaki broj verzije. Radne verzije nisu na ovom popisu.",
  partial: "Znak + znači da postoje i starije verzije.",
  pastes: "Broje se lijepljenja iznad zadanog praga. Duljina umetka u znakovima ne otkriva izvor teksta.",
  gaps: "Broje se praznine u primljenom zapisu i prijave nepristiglih koraka. Broj ne govori zašto zapis nedostaje.",
  requests: "Broje se upiti u razgovoru. Broj ne govori koliko je odgovora ušlo u rad.",
  transfers: "Broje se zabilježeni prijenosi u rad. Nije vidljivo koliko je prenesenog teksta ostalo.",
  attached: "Broje se samo različiti razgovori u nalazima podudaranja. Broj ne obuhvaća priloge bez nalaza.",
  notes: "Broje se napomene studenta uz zadatak. Broj ne govori jesu li promjene potrebne.",
  bars: "Stupac zbraja minute sesija prema danu početka. Prikaz obuhvaća do sedam dana sa sesijama, koji ne moraju biti uzastopni.",
} as const;
