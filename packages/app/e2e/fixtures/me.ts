// ARH-B4: readSession checks GET /api/v1/me against the server contract, so a
// spec's session must be a whole profile.me.get body. A spec names what it is
// about; this adds the required fields it leaves out. All values are invented.
type Me = {
  roles: readonly string[];
  displayName?: string | null;
  institution?: { slug?: string; displayName: string | null };
  journalScope?: string;
  sessionTag?: string;
  unit?: { slug: string; displayName: string | null };
  mentorshipEligible?: boolean;
  operator?: boolean;
  appAdmin?: boolean;
};

// Defaults apply to an explicit undefined too: JSON would drop such a field.
export function me({ displayName = null, journalScope = "a".repeat(64), sessionTag = "b".repeat(64), institution, ...rest }: Me) {
  return { ...rest, displayName, journalScope, sessionTag, institution: { slug: "izm", displayName: null, ...institution } };
}
