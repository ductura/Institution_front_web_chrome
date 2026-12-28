// ED-KRUG-04: the dot and selection use editor colours (tokens.css, prototype.css and prototype-look.css).
// Mix 65% of each into the ring's #0d0d0d for the wedges so the gold checked labels still have 4.5:1 contrast.
// Dark sheet shades retain the hue with at least 3:1 against paper and 4.5:1 against ink.
// Black keeps ToolRing's original colours, including the warm selection on the sheet.
export const RING_COLOURS = [
  { id: "black", dot: "#1e1e1d", part: "#1e1e1d", darkShade: "#7f6a3d" },
  { id: "graphite", dot: "#55534d", part: "#3c3b37", darkShade: "#6d6d67" },
  { id: "night", dot: "#24303a", part: "#1c242a", darkShade: "#636e78" },
  { id: "blue", dot: "#355b81", part: "#274058", darkShade: "#487096" },
  { id: "sapphire", dot: "#4a6fa5", part: "#354d70", darkShade: "#476ea4" },
  { id: "violet", dot: "#6d55a3", part: "#4b3c6f", darkShade: "#775fae" },
  { id: "plum", dot: "#7a3e9d", part: "#542d6b", darkShade: "#8f53b0" },
  { id: "brick", dot: "#9c3f33", part: "#6a2e26", darkShade: "#ae5045" },
  { id: "rust", dot: "#94452e", part: "#653122", darkShade: "#a5573e" },
  { id: "copper", dot: "#a8551a", part: "#723c15", darkShade: "#a95619" },
  { id: "ochre", dot: "#806529", part: "#58461f", darkShade: "#84692b" },
  { id: "coffee", dot: "#6b5420", part: "#4a3b19", darkShade: "#806a36" },
  { id: "sage", dot: "#4f7d4e", part: "#385637", darkShade: "#4b7748" },
  { id: "forest", dot: "#2f6f3e", part: "#234d2d", darkShade: "#387a47" },
  { id: "pine", dot: "#2d7153", part: "#224e3b", darkShade: "#34795b" },
] as const;
export type RingColour = (typeof RING_COLOURS)[number]["id"];

export function ringColour(value: unknown) {
  return RING_COLOURS.find(colour => colour.id === value) ?? RING_COLOURS[0];
}

// The ring is a body portal, while the sheet and table live below the editor. Scope their common
// variables to the lifetime of the writing toolbar, restoring any values supplied by the page.
export function applyRingColour(root: HTMLElement, id?: RingColour) {
  const colour = ringColour(id);
  if (colour.id === "black") return;
  const values = { "--k1": colour.part, "--kd": colour.dot, "--ring-shade": colour.dot, "--ring-shade-dark": colour.darkShade };
  const style = root.style;
  const previous = Object.keys(values).map(name => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const);
  for (const [name, value] of Object.entries(values)) style.setProperty(name, value);
  return () => {
    for (const [name, value, priority] of previous) style.setProperty(name, value, priority);
  };
}
