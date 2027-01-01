import { stepsTextEn } from "./messages.en";
import type { StepsWords } from "./words";

export const stepsWordsEn: StepsWords = { ...stepsTextEn, when: (at) => at.replace(" u ", " at ") };
