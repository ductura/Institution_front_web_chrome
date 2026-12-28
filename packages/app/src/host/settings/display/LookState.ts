import {createContext} from "react";
export const looks = ["Original", "Minimal", "Compact", "Glass", "Focus"] as const;
export const faces = [
  "Ductura",
  "Newsreader",
  "Instrument Sans",
  "Literata",
  "Sustav",
  "Geist",
  "Manrope",
  "IBM Plex Sans",
  "Source Serif 4",
  "DM Sans",
] as const;
export const defaults = { glide:"smooth", look: "Original", face: "Ductura", theme: "dark", motion: "normal", surface: "normal", size: 1 };
export type Preferences = typeof defaults;
export const choices = {
  glide:["smooth","spring","fast","slow","off"],
  look: looks,
  face: faces,
  theme: ["system", "dark", "light"],
  motion: ["normal", "less", "off"],
  surface: ["normal", "less", "off"],
  size: [0.9, 1, 1.1, 1.2, 1.3],
};
export function parseAppearance(raw: string | null, previousTheme: string | null = null): Preferences {
  const out = { ...defaults };
  if (previousTheme === "light" || previousTheme === "dark") out.theme = previousTheme;
  try {
    const input: unknown = JSON.parse(raw ?? "null");
    if (input && typeof input === "object")
      for (const name of Object.keys(choices) as (keyof Preferences)[]) {
        const value = (input as Record<string, unknown>)[name];
        if ((choices[name] as readonly unknown[]).includes(value)) Object.assign(out, { [name]: value });
      }
  } catch {
    /* Invalid browser preference. */
  }
  return out;
}
export const Appearance = createContext(defaults);
export const SetAppearance = createContext<((prefs: Preferences) => void) | null>(null);
