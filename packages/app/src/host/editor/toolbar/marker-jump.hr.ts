export const markerJumpHr = {
  title: "Boje markera",
  colour: "Boja markera",
  name: "Naziv boje",
  temporary: "Nazivi vrijede samo dok je ovaj rad otvoren.",
  previous: "Prethodno",
  next: "Sljedeće",
  missing: "U prikazanom tekstu više nema te boje.",
  option: (name: string, count: number) => `${name} (${count})`,
} as const;
