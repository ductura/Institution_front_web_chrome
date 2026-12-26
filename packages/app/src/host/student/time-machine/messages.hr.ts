export const timeMachineMessages = {
  footnote: (note: string): string => ` [fusnota: ${note}]`,
  citation: (source: string, locator: string): string => ` [${source}${locator === "" ? "" : `, ${locator}`}]`,
  citationUnknown: "navod",
} as const;
