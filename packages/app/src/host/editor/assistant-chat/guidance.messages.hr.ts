// ED-OGL-5 (sample `assistPane`): the Uputa nastavnika box, the chapter box and the guidance rows of the Pomoćnik panel.
export const guidanceHr = {
  instructions: "Uputa nastavnika",
  noChapter: "Rad",
  outline: "Prve rečenice",
  outlineHint: (n: number) => (n === 1 ? "1 odlomak" : `${n} odlomaka`),
  seams: "Prijelazi u tekstu",
  seamsHint: (n: number) => (n === 1 ? "1 prijelaz" : `${n} prijelaza`),
  terms: "Česti pojmovi",
  termsHint: (n: number) => (n === 1 ? "1 pojam" : `${n} pojmova`),
  shape: "Duljina rečenica",
  shapeHint: "Ritam rečenica na mjestu kursora",
  holes: "Mjesta za dopunu",
  holesHint: (n: number) => (n === 1 ? "1 prazno mjesto" : `${n} praznih mjesta`),
} as const;
