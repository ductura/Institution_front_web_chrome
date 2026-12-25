// ED-17 (NF2-P15): how much a restore changes, said beside the change itself.
/** Croatian plural of "odlomak": 1 odlomak, 2–4 odlomka, otherwise odlomaka (11–14 too). */
export function paragraphs(n: number): string {
  const ten = n % 10, hundred = n % 100;
  if (ten === 1 && hundred !== 11) return `${n} odlomak`;
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return `${n} odlomka`;
  return `${n} odlomaka`;
}
