// TEH-190: the words of the Mohr circle tool. The menu label is separate so the dialog can load only when opened.
export const mohrMenuLabel = "Mohrova kružnica";

export const mohrHr = {
  title: mohrMenuLabel,
  note: "Ravninsko stanje naprezanja. Koraci se upisuju u rad uz crtež.",
  sx: "Normalno naprezanje σx",
  sy: "Normalno naprezanje σy",
  txy: "Posmično naprezanje τxy",
  unit: "Jedinica",
  invalid: "Upišite tri broja.",
  preview: "Crtež Mohrove kružnice",
  stepsTitle: "Koraci konstrukcije",
  cancel: "Odustani",
  insert: "Umetni u rad",
  inserting: "Umetanje …",
  done: "Mohrova kružnica je umetnuta.",
  failed: "Crtež nije umetnut.",
  source: "vlastiti izračun",
  given: (x: string, y: string, t: string) => `Zadano: σx = ${x}, σy = ${y}, τxy = ${t}.`,
  points: (x: string, y: string, t: string, minusT: string) => `Točke na kružnici: X (${x}; ${t}) i Y (${y}; ${minusT}).`,
  centre: (c: string) => `Središte na osi σ: C = (σx + σy) / 2 = ${c}.`,
  radius: (r: string) => `Polumjer: R = √(((σx − σy) / 2)² + τxy²) = ${r}.`,
  principal: (a: string, b: string) => `Glavna naprezanja: σ1 = C + R = ${a}, σ2 = C − R = ${b}.`,
  shear: (r: string) => `Najveće posmično naprezanje u ravnini: τmax = R = ${r}.`,
  angle: (a: string) => `Kut glavnog smjera: θp = ½ · atan2(2τxy, σx − σy) = ${a}°.`,
  noAngle: "Kružnica je točka, pa glavni smjer nije određen.",
};
