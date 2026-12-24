// The words of a read-only slides work, the same for whoever reads it. Interface text is Croatian.
export const slidesReadingText = {
  slideListLabel: "Popis slajdova",
  slideOf: "Slajd {n} od {total}",
  selectSlide: "Prikaži slajd {n}: {title}",
  untitled: "bez naslova",
  layout: "Raspored",
  notesTitle: "Bilješke govornika",
  noNotes: "Nema bilješki.",
  emptySlide: "Slajd je prazan.",
  imageBlock: "Slika: {alt}",
  noSlides: "Rad nema slajdova.",
} as const;

export const layoutNames = {
  title: "Naslovni slajd",
  titleContent: "Naslov i sadržaj",
  twoColumns: "Dva stupca",
  imageOnly: "Samo slika",
} as const;

export const slotNames = {
  title: "Naslov",
  subtitle: "Podnaslov",
  body: "Sadržaj",
  left: "Lijevi stupac",
  right: "Desni stupac",
  image: "Slika",
} as const;

export function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}
