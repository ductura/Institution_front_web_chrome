export const withoutMessages = {
  open: "Rad bez jednog umetka",
  item: (change: number, text: string) => `Promjena ${change}: ${text}`,
  title: (change: number) => `Rad bez umetka iz promjene ${change}`,
  imagined: "Zamišljeni prikaz. Rad nikad nije ovako izgledao, a zapis i predana verzija ostaju isti.",
  later: "Izostavljen je samo tekst te promjene koji je još u radu. Ono što je poslije dopisano ostaje.",
  sheet: (change: number) => `Zamišljeni prikaz rada bez umetka iz promjene ${change}`,
} as const;
