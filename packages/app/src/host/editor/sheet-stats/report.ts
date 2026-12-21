// LM-N1-WEB: the short written form of a test result, "t(28)=2,14; p=0,04", with the Croatian decimal comma.
// Notation only, so there is no catalogue text here.
import { fixed2 } from "../../student/statistical-analysis/number-format";
import type { ChiSquare, TValue } from "./significance";

/** "p<0,001"; three decimals under 0,01 and where two decimals would read as 0,05; otherwise two. */
export function formatP(p: number): string {
  if (p < 0.001) return "p<0,001";
  const two = p.toFixed(2);
  return `p=${(p < 0.01 || two === "0.05" ? p.toFixed(3) : two).replace(".", ",")}`;
}

const formatDf = (df: number) => (Number.isInteger(df) ? String(df) : fixed2(df)!);

export const reportT = ({ t, df, p }: TValue): string => `t(${formatDf(df)})=${fixed2(t)}; ${formatP(p)}`;

export const reportChiSquare = ({ statistic, df, n, p }: ChiSquare): string =>
  `χ²(${df}, N=${n})=${fixed2(statistic)}; ${formatP(p)}`;
