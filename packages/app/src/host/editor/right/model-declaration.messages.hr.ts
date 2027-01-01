export const modelDeclarationHr = {
  title: "Program za modeliranje",
  hint: "Navedite program i svoje odluke u tekstu rada.",
  explanation: "Odlomak će biti dio rada. Izjava o uporabi umjetne inteligencije ostaje zasebna.",
  program: "Naziv programa",
  examples: "Primjerice Robot, SCIA ili AutoCAD.",
  purpose: "Za što ste koristili program?",
  decisions: "Koje ste odluke donijeli sami?",
  decisionsHint: "Opišite, primjerice, kako ste odabrali opterećenja ili uvjete oslanjanja.",
  preview: "Pregled odlomka",
  paragraph: (program: string, purpose: string, decisions: string) =>
    `Program za modeliranje: ${program} Namjena: ${purpose} Moje odluke: ${decisions}`,
  cancel: "Odustani",
  confirm: "Dodaj na kraj rada",
  refused: "Odlomak nije dodan. Provjerite možete li uređivati rad.",
  added: "Odlomak je dodan na kraj rada. Dodavanje možete poništiti.",
} as const;
