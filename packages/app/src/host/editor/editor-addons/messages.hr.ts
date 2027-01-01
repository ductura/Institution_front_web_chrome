// "Dodaci editora" (prototype rich.js `X.hooks.dlg.rmods`). The prototype's note on planned add-ons is left out.
export const editorAddonsHr = {
  title: "Dodaci editora",
  menuHint: "formule, kod",
  intro: (profile: string) => `Formule su uključene, a ostali dodaci prema profilu fakulteta${profile ? ` (${profile})` : ""}. Svaki možete uključiti ili isključiti sami.`,
  formula: { name: "Formule", description: "Matematički izrazi s brojem, upisani u LaTeX-u" },
  code: { name: "Kod", description: "Blok programskog koda u pismu jednake širine" },
  profileOn: ", uključeno po profilu",
  profileOff: ", profil ga ne uključuje",
  standard: ", uobičajeno uključeno",
  choice: ", po Vašem izboru",
  on: "Uključeno",
  off: "Isključeno",
  where: "Uključeni dodaci su u izborniku Umetni.",
  done: "Gotovo",
} as const;
