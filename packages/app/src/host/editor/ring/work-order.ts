// ED-POB-103: which tools of the empty line come first for each kind of work. Order only: every tool stays on offer,
// the faculty's specialist tools are placed by `defaultTools`, and the student's own choice comes before both.
const QUICK = ["heading", "list", "image", "table"] as const;
const SEMINAR = ["heading", "list", "table", "image"] as const;
const THESIS = ["heading", "table", "image", "list"] as const;

export const WORK_ORDER: Readonly<Record<string, readonly string[]>> = {
  short_paper: QUICK, essay: QUICK, seminar_paper: SEMINAR,
  bachelor_thesis: THESIS, master_thesis: THESIS, specialist_thesis: THESIS, doctoral_thesis: THESIS,
};

/** The items in the order of the kind of work; one the table does not name keeps its place after those it does. */
export function inWorkOrder<T extends { readonly id: string }>(items: readonly T[], workType: string | undefined): readonly T[] {
  const order = workType ? WORK_ORDER[workType] : undefined;
  if (!order) return items;
  const rank = (item: T) => { const at = order.indexOf(item.id); return at < 0 ? order.length : at; };
  return [...items].sort((a, b) => rank(a) - rank(b));
}
