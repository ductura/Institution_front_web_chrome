import type { SubmissionStyle } from "./submission-styles";

/**
 * The print versions this web knows; the server's rule is its print-version.ts. 2 justifies the exported pages and 3
 * writes the exported literature list in the faculty's style, so neither changes what is drawn here.
 */
const KNOWN_PRINT_VERSIONS: readonly number[] = [1, 2, 3];

/** An unknown version, or null, is told to the reader: the submitted files may differ from what the page draws. */
export const unknownPrint = (read: SubmissionStyle): boolean =>
  read.kind === "ready" && read.printVersion !== undefined
  && (read.printVersion === null || !KNOWN_PRINT_VERSIONS.includes(read.printVersion));
