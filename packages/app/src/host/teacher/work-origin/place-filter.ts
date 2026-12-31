// The cards of "Ukratko" choose what "Važna mjesta" lists, so the choice is made in one place and nothing is written twice.
import { createContext } from "react";

export type PlaceFilter = "all" | "paste" | "assistant" | "import" | "gap" | "versions";

export const PlaceFilterContext = createContext<{ readonly chosen: PlaceFilter; readonly choose: (next: PlaceFilter) => void }>(
  { chosen: "all", choose: () => {} });
