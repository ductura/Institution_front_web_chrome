"use client";

/**
 * ED-CIJELI: what the proofs add to the Izvori list, in the prototype's own places (right.js vSrc): the mentor's
 * requests under the scope switch (`srcTop`, sources2.js 69) and a source's proofs in its opened row (`srcOpen`,
 * proofs.js 27). The proofs panel provides it; the list draws it where the prototype does. Empty: nothing is added.
 */

import { createContext, type ReactNode } from "react";

export type SourceExtras = {
  /** The card of the mentor's requests, under the scope switch. */
  readonly requests?: ReactNode;
  /** A source's proofs, drawn in its opened row. */
  readonly row?: (sourceId: string) => ReactNode;
  /** Opens the picture picker for a source ("Priloži" of a request). */
  readonly attach?: (sourceId: string) => void;
  /** Brings a citation of the source (and page) into view; false when there is none. */
  readonly show?: (sourceId: string, page: string) => boolean;
};

export const SourceExtrasContext = createContext<SourceExtras>({});
