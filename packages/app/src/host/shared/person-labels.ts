// Two people of the same name must not look the same where one of them is picked: the repeated name carries
// what sets the person apart (the group, the course, the work). A name that stands alone stays as it is.
export type NamedPerson = { readonly key: string; readonly name: string; readonly detail: string | null };

/** What a student without a group carries when the name repeats. */
export const NO_GROUP = "bez grupe";

export function personLabels(people: readonly NamedPerson[]): ReadonlyMap<string, string> {
  const holders = new Map<string, Set<string>>();
  for (const { key, name } of people) holders.set(name, (holders.get(name) ?? new Set<string>()).add(key));
  return new Map(people.map(({ key, name, detail }) =>
    [key, detail && holders.get(name)!.size > 1 ? `${name} (${detail})` : name]));
}
