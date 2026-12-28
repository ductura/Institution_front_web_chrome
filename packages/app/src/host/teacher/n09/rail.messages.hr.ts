import { panelMessages, railMessages as common } from "./messages.hr";

export const railMessages = {
  ...common,
  previewFormat: panelMessages.kindFormat,
  previewBaseline: "Stanje prije odabranog dijela",
  previewNoText: "Nema tekstualnog isječka.",
} as const;
