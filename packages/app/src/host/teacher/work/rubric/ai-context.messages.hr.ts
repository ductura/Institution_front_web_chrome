/** OC-53: what the teacher sees about AI next to the criteria. A statement of facts, never a judgment. */
export const aiContextHr = {
  roleLabel: "Vaša uloga na kolegiju",
  role: { holder: "nositelj", assistant: "asistent" },
  heading: "AI na ovom radu",
  policyLabel: "Pravilo kolegija",
  assignmentPolicyLabel: "Pravilo zadatka",
  policy: { prohibited: "AI je zabranjen", partially_allowed: "AI je djelomično dopušten", encouraged: "AI se potiče" },
  policyUnknown: "nije učitano",
  levelLabel: "AI razina zadatka",
  courseLevelLabel: "AI razina kolegija",
  levelUnknown: "nije učitana",
  statementLabel: "Izjava o AI",
  used: "AI je korišten",
  usedFor: (purposes: string): string => `AI je korišten: ${purposes}`,
  notUsed: "AI nije korišten",
  none: "izjave nema",
  unknown: "nije učitana",
};
