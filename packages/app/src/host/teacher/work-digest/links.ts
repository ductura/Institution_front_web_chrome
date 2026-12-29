import type { IndicatorId } from "./model";

/** The explanation belongs to this indicator, not to an inferred moment in the replay. */
export const explanationId = (id: IndicatorId) => `sm-mjera-${id}`;
// These values still lead to the timeline. Their captions lead to the definition of the count.
const common = {
  definitions: true,
  words: "#kako-je-nastao",
  time: "#kako-je-nastao",
  sources: `#${explanationId("sources")}`,
  lekta: `#${explanationId("lekta")}`,
} as const;

export const teacherLinks = { ...common, record: "#sm-praznine" } as const;
export const studentLinks = { ...common, record: `#${explanationId("record")}` } as const;
