// TEH-192: the words of the Smith chart tool. The menu label is separate so the dialog can load only when opened.
export const smithMenuLabel = "Smithov dijagram";

export const smithHr = {
  title: smithMenuLabel,
  note: "Točka impedancije u odnosu na referentnu impedanciju. Svaki pomak je jedan korak.",
  z0: "Referentna impedancija Z0 (Ω)",
  r: "Djelatni otpor R (Ω)",
  x: "Jalovi otpor X (Ω)",
  invalid: "Z0 mora biti veći od nule, R nula ili veći, a svi pomaci brojevi.",
  addSeries: "Dodaj serijsku reaktanciju",
  addLine: "Dodaj vod",
  series: "Serijska reaktancija ΔX (Ω)",
  line: "Duljina voda l/λ (prema generatoru)",
  remove: "Ukloni pomak",
  preview: "Crtež Smithova dijagrama",
  stepsTitle: "Koraci",
  cancel: "Odustani",
  insert: "Umetni u rad",
  inserting: "Umetanje …",
  done: "Smithov dijagram je umetnut.",
  failed: "Crtež nije umetnut.",
  source: "vlastiti izračun",
  reference: (z0: string) => `Referentna impedancija: Z0 = ${z0} Ω.`,
  start: (name: string, z: string, zn: string, g: string) => `Točka ${name}: Z = ${z} Ω, z = Z / Z0 = ${zn}, Γ = ${g}.`,
  movedSeries: (dx: string) => `Pomak: serijska reaktancija ΔX = ${dx} Ω (po kružnici stalnog r).`,
  movedLine: (l: string) => `Pomak: vod duljine ${l} λ prema generatoru (|Γ| ostaje isti).`,
  infinite: "beskonačno",
};
