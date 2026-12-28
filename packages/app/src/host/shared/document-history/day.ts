import { formatDate, formatTime } from "@ductura/ui";

import { DEFAULT_REGION, dateOptions, type Region } from "../../settings/region/region";

/** The one way "Povijest rada" writes a moment, on the person's clock: "04. 11. 2026. 11:21". */
export function historyDay(instant: string, region: Region = DEFAULT_REGION): string {
  const options = dateOptions(region);
  const date = formatDate(instant, "hr", options).replace(/^(\d\d)\.(\d\d)\./, "$1. $2. ");
  return date === "" ? instant : `${date} ${formatTime(instant, { ...options, locale: "hr" })}`;
}
