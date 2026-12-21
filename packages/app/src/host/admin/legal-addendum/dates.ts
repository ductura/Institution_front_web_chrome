import { useRegion } from "../../settings/region/use-region";

/** "05.10.2026." as Croatian writes it: "5. 10. 2026.", kept on one line Any other format the person chose stays as it is. */
export const spaced = (text: string): string => text.replace(/^0?(\d+)\.0?(\d+)\.(\d{4})\.$/, "$1.\u00a0$2.\u00a0$3.");

/** The person's own date format, with the dotted form spaced. */
export function useSpacedDate(): (value: string) => string {
  const { date } = useRegion("hr");
  return (value) => spaced(date(value));
}
