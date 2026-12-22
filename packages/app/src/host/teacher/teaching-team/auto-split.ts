// NTE-KLG-3: the automatic split of the students who are in no seminar group yet. Pure and deterministic:
// the same roster always gives the same proposal, nothing is random and nothing is sent from here.

/** The contract's bound of one group's `studentIds` (institution.teaching-group-members.put). */
export const MAX_GROUP_STUDENTS = 500;

type Student = { id: string; name: string; groupId: string | null };
type Group = { id: string; name: string };

export type SplitPlan = {
  /** Per group that gets someone: the whole membership to send (the present students first, then the new ones). */
  groups: { groupId: string; name: string; added: string[]; studentIds: string[] }[];
  /** The ungrouped students nobody could be put to: every group is full. */
  left: string[];
};

/**
 * Puts each ungrouped student, in the order of surname-name then id, into the group that has the fewest students at that
 * moment (ties to the group listed first). Students already in a group are never moved: moving is a separate, explicit act.
 * A group at its limit gets nobody; students nobody can take are listed in `left`, never cut off silently.
 */
export function planAutoSplit(groups: Group[], students: Student[], limit = MAX_GROUP_STUDENTS): SplitPlan {
  const members = new Map(groups.map(({ id }) => [id, students.filter((row) => row.groupId === id).map((row) => row.id)]));
  const added = new Map(groups.map(({ id }) => [id, [] as string[]]));
  const open = students
    .filter((row) => row.groupId === null)
    .sort((a, b) => a.name.localeCompare(b.name, "hr") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const left: string[] = [];
  for (const student of open) {
    let target: Group | undefined;
    let least = Infinity;
    for (const group of groups) {
      const size = members.get(group.id)!.length + added.get(group.id)!.length;
      if (size < limit && size < least) { target = group; least = size; }
    }
    if (target) added.get(target.id)!.push(student.id); else left.push(student.id);
  }
  return {
    groups: groups.filter(({ id }) => added.get(id)!.length > 0)
      .map(({ id, name }) => ({ groupId: id, name, added: added.get(id)!, studentIds: [...members.get(id)!, ...added.get(id)!] })),
    left,
  };
}
