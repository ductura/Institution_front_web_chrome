// The views the Studio window may ask the app to open. The app lists the ones this role has; the frame can ask for no other.
export const studioViews = ["diff", "remarks", "review", "preview", "receipt"] as const;
export type StudioView = (typeof studioViews)[number];

export function asStudioView(value: unknown): StudioView | null {
  return studioViews.find((view) => view === value) ?? null;
}
