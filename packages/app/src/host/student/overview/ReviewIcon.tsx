/** The line icons of the review screens (Design Studio 2.0), 24 px grid, one weight. */
const PATHS = {
  back: "M19 12H5m7-7-7 7 7 7", next: "M5 12h14m-7-7 7 7-7 7", right: "M9 5l7 7-7 7", left: "M15 5l-7 7 7 7",
  search: "M19 19l-4-4M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0", close: "M6 6l12 12M6 18 18 6", check: "M5 12l4 4L19 6",
  Filtri: "M3 7h4m4 0h10M7 5h4v4H7zM3 17h10m4 0h4m-8-2h4v4h-4z", Poredaj: "M7 4v16l-4-4m14 4V4l4 4M7 20l4-4m6-12-4 4",
  Prikaz: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", reset: "M4 5v6h6M4 11a8 8 0 1 1 2 7",
  Prioritet: "M5 21V4m0 1q4-3 8 0t8 0v10q-4 3-8 0t-8 0", time: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  Naziv: "M3 17l4-11 4 11m-6-4h5m5-7h6l-6 11h6", Kolegij: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  Popis: "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12", Kompaktno: "M3 5h18M3 10h18M3 15h18M3 20h18",
  Mreža: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", side: "M3 4h18v16H3zM14 4v16",
  expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6", count: "M9 3 6 21M18 3l-3 18M4 9h17M3 15h17",
} as const;

export function ReviewIcon({ name, className }: { name: keyof typeof PATHS; className?: string | undefined }) {
  return <svg className={className} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
