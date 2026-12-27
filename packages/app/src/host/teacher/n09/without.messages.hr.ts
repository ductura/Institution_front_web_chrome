export const withoutMessages = {
  open: "Rad bez jednog umetka",
  item: (change: number, text: string) => `Promjena ${change}: ${text}`,
  imagined: (change: number) => `Zamišljeni prikaz bez umetka iz promjene ${change}.`,
  unchanged: "Zapis i predana verzija ostaju isti.",
  later: "Izostavljen je samo tekst te promjene koji je još u radu. Ono što je poslije dopisano ostaje.",
  back: "Vrati prikaz rada",
} as const;
