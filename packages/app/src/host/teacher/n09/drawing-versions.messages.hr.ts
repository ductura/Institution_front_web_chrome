// R-11: the drawings of the work inside the replay.
export const drawingVersionsMessages = {
  title: "Crteži rada",
  intro: "Sve verzije crteža redom. Promjena se otvara u reprodukciji, a crtež kakav je tada bio stoji uz tijek pisanja.",
  place: "Mjesto verzije određuje dio zapisa koji je na poslužitelj stigao prije nje. Ako je tekst pisan bez mreže, verzija može stajati ranije nego što je nastala. U zajedničkom radu navedeni su samo crteži studenta pod kojim se rad vodi.",
  now: (count: number) => `Crteži uz ovu promjenu: ${count}`,
  none: "Do ove promjene nije dodan nijedan crtež.",
  version: (title: string, version: number) => `${title}, verzija ${version}`,
  alt: (title: string, version: number) => `Prikaz crteža ${title}, verzija ${version}`,
  after: (n: number) => `Dodano nakon promjene ${n}.`,
  before: "Dodano prije prve zabilježene promjene.",
  unplaced: "U učitanom zapisu nema mjesta ove verzije.",
  open: (n: number) => `Otvori promjenu ${n}`,
  loading: "Učitavam prikaz…",
  noPicture: "Prikaz ove verzije nije dostupan u pregledniku.",
  failed: "Crteži rada trenutačno se ne mogu učitati.",
  retry: "Pokušaj ponovno",
} as const;
