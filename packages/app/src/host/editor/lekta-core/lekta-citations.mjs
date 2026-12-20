// STU-PROVJERA-PLUS-WEB: the one door the core's check of typed citations against the typed list of sources uses into
// Lekta (packages/lekta/ductura/provjera-citata.ts). Ductura writes no rule of its own here ("Lekta uzvodno"). A plain
// module with its types in the .d.mts beside it, so the host's typecheck does not read Lekta's sources under its
// stricter settings (the same way as ./lekta-reference.mjs and packages/lekta/ductura/*.mjs).
export { provjeriCitate } from "../../../../../lekta/ductura/provjera-citata.ts";
