// EF-187/188. Describe the unit actually shown, without inferring intent or identity.
export const indicatorNotes = {
  words: "Broje se riječi u tijelu rada. Broj ne pokazuje kvalitetu teksta.",
  time: "Minute uređivanja izvan zabilježenih praznina broje se jednom, bez stanki duljih od pet minuta. Taj zbroj ne mjeri trud ni vrijeme razmišljanja.",
  timeline: "Graf zbraja trajanje sesija zaokruženo na cijele minute, najmanje jednu po sesiji. Zbroj ne mjeri trud.",
  sources: "Broje se različiti izvori s popisa navedeni u editoru. Broj ne pokazuje jesu li prikladni.",
  lekta: "Broje se odstupanja u obliku rada. Lekta ovdje ne ocjenjuje sadržaj.",
  record: "Praznine označavaju dijelove zapisa koji nedostaju. Ni cjelovit zapis ne pokazuje tko je pisao.",
  days: "Broj dana obuhvaća sve datume od prve do posljednje sesije, uključujući dane bez pisanja.",
  additions: "U dodane riječi ulaze i umetci. Taj se broj može razlikovati od broja riječi u sadašnjem tekstu.",
  rate: "Za prikazanu brzinu zbroj dodanih riječi dijeli se zbrojem minuta u sesijama za koje je brzina dostupna.",
  share: "Udio uspoređuje ovu sesiju sa svim sesijama prema navedenoj mjeri. Ne pokazuje koliko je teksta te sesije ostalo u radu.",
} as const;
