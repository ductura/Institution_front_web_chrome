import { BASE_PATH } from "../../../bases";

/**
 * Public sign-in opens the application's AAI@EduHr screen directly. The old
 * /ulaz device picker added another screen before the same sign-in page.
 * Download and help links keep the edge's absolute paths (D-318).
 */
export const EDGE_SIGN_IN = `${BASE_PATH}/prijava`;
export const EDGE_HOME = "/";
export const EDGE_DOWNLOADS = "/preuzimanja";
/** The Windows and macOS buttons lead to their own sections of /preuzimanja (ids in pages/content.hr.ts). */
export const EDGE_DOWNLOADS_WINDOWS = `${EDGE_DOWNLOADS}#windows`;
export const EDGE_DOWNLOADS_MACOS = `${EDGE_DOWNLOADS}#macos`;

/** The footer links, in order: help, contact, terms, privacy, accessibility, status, imprint. */
export const EDGE_FOOTER = {
  help: "/pomoc",
  contact: "/kontakt",
  terms: "/uvjeti-koristenja",
  privacy: "/privatnost",
  accessibility: "/pristupacnost",
  status: "/stanje",
  imprint: "/impresum",
} as const;

/**
 * The host opens a link to a path of its own pages through the router
 * (Host.tsx); it leaves links with a target other than "_self" to the browser.
 * "_top" is the same window, so an edge path opens as a full page load (no
 * `location`, which only api.ts may use).
 */
const edgeLink = <H extends string>(href: H) => ({ href, target: "_top" }) as const;

export const EDGE_LINK = edgeLink(EDGE_SIGN_IN);
export const EDGE_HOME_LINK = edgeLink(EDGE_HOME);
export const EDGE_DOWNLOADS_LINK = edgeLink(EDGE_DOWNLOADS);
export const EDGE_WINDOWS_LINK = edgeLink(EDGE_DOWNLOADS_WINDOWS);
export const EDGE_MACOS_LINK = edgeLink(EDGE_DOWNLOADS_MACOS);
export { edgeLink };
