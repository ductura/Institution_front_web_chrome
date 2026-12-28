import { appHref } from "../../../../../../src/components/index.ts";

export const skicaHref = (base: string, id: string): string => appHref(base, `/student/skica/${encodeURIComponent(id)}`);
/** Opening this address starts a new skica ("Novi rad" of the home and of the works window links here). */
export const NEW_SKICA = "nova";
