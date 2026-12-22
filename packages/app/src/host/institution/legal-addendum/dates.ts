import { formatDate } from "@ductura/ui";

import { dateOptions, INSTITUTION_ZONE, type Region } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";

/** "05.10.2026." as Croatian writes it: "5. 10. 2026.", kept on one line. Any other format the person chose stays as it is. */
export const spaced = (text: string): string => text.replace(/^0?(\d+)\.0?(\d+)\.(\d{4})\.$/, "$1.\u00a0$2.\u00a0$3.");

/** A day the institution set (it begins at midnight there), in the person's format: their own zone never moves it. */
export const institutionDay = (instant: string, region: Region): string =>
  spaced(formatDate(instant, "hr", { ...dateOptions(region), timeZone: INSTITUTION_ZONE }));

/** `date`: when something happened, in the person's zone. `day`: a day of validity, in the institution's. */
export function useAddendumDates(): { date: (instant: string) => string; day: (instant: string) => string } {
  const { date, region } = useRegion("hr");
  return { date: (instant) => spaced(date(instant)), day: (instant) => institutionDay(instant, region) };
}
