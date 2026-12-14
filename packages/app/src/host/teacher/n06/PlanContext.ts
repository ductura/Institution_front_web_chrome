import { createContext } from "react";

/** A teacher's working selection, separate from submitting a request for revision. */
export const PlanContext = createContext<{
  omitCreated?: (threadId: string) => void;
  included: (number: number) => boolean;
  toggle: (number: number) => void;
} | null>(null);
