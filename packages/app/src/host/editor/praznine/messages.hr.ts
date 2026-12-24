export const holesHr = {
  banner: (n: number, word: string) => `${n} ${word} s oznakom [?] ili [izvor]. ${word === "mjesto" ? "Ne zaustavlja" : "Ne zaustavljaju"} predaju.`,
  jump: "Idi na prvo",
  label: "Mjesta za provjeru",
} as const;
