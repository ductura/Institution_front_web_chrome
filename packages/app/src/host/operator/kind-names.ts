/** ARH-S9d: names of the kinds of action in the logs; a kind without a name is shown as OTHER_KIND, never as its raw key. */
export const OTHER_KIND = "other";
export type KindNames = Readonly<Record<string, string>> & { readonly [OTHER_KIND]: string };

/** The key a row is named and filtered by: the server's kind when it has a name, otherwise OTHER_KIND. */
export const kindKey = (names: KindNames, action: string): string => (Object.hasOwn(names, action) ? action : OTHER_KIND);

export const kindName = (names: KindNames, action: string): string => names[kindKey(names, action)] ?? names[OTHER_KIND];

/**
 * Filter options for the kinds in the loaded rows, plus the one already chosen. A kind that no loaded row has is not
 * offered: a server that does not record it yet would otherwise look as if the action had never happened.
 */
export function kindOptions(names: KindNames, rows: readonly { readonly actionKey: string }[], chosen: string): { value: string; label: string }[] {
  const present = new Set([...rows.map((row) => row.actionKey), chosen]);
  return Object.entries(names).filter(([value]) => present.has(value)).map(([value, label]) => ({ value, label }));
}
