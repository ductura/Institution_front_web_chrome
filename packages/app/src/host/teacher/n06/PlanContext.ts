import { createContext } from "react";

/** A teacher's working selection, separate from submitting a request for revision. */
export const PlanContext = createContext<{
  included: (number: number) => boolean;
  toggle: (number: number) => void;
} | null>(null);
