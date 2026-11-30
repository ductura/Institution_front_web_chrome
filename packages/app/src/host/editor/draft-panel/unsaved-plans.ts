// F4-PM2-R15: the plan whose last PUT did not succeed, per document. It outlives the panel (the dialog unmounts on
// close), so reopening shows that plan with the save-failure message instead of the older one from the server.
import type { DraftPlan } from "./draft-model";

export const unsavedPlans = new Map<string, DraftPlan>();
