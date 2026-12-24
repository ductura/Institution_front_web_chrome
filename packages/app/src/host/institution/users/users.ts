// ADM-KOR-1: /ustanova/korisnici, all users of the institution, search and the role filter (logic only).
// Over the contract extract (src/client/migration-contracts.generated.json):
//   institution.users.get ?page&role&state -> 200 { users[<=100], page, total }
// The route filters by role and state and pages; it has no search, so search runs here on the page read.
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { failed, type FailedKind, type PersonName } from "../reads";

type Body = Extract<ApiResult<"institution.users.get">, { ok: true }>["body"];
export type InstitutionUser = Body["users"][number];
export type UserRole = InstitutionUser["roles"][number];
export type UserState = InstitutionUser["state"];
export type UsersPage = { readonly users: readonly InstitutionUser[]; readonly page: number; readonly total: number };
export type UsersRead = { kind: "ok"; value: UsersPage } | { kind: FailedKind | "tooMany" };

export const ROLES: readonly UserRole[] = ["admin", "network_engineer", "teacher", "student"];
export const STATES: readonly UserState[] = ["active", "pending", "left"];
export const PAGE_SIZE = 100;

export type UsersQuery = { readonly page?: number; readonly role?: UserRole; readonly state?: UserState };

/** One page of users. A page other than the asked one, or more users than a page holds, is unavailable. */
export async function readInstitutionUsers(query: UsersQuery = {}, options: ApiOptions = {}): Promise<UsersRead> {
  const page = query.page ?? 1;
  if (!Number.isInteger(page) || page < 1 || page > 99999) return { kind: "unavailable" };
  let result: ApiResult<"institution.users.get">;
  try {
    result = await createApi(options)("institution.users.get", {
      params: undefined, body: undefined,
      query: {
        page: String(page),
        ...(query.role === undefined ? {} : { role: query.role }),
        ...(query.state === undefined ? {} : { state: query.state }),
      },
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (!result.ok) return { kind: result.status === 429 ? "tooMany" : failed(result.status) };
  const { users, page: answered, total } = result.body;
  if (answered !== page || users.length > PAGE_SIZE) return { kind: "unavailable" };
  return { kind: "ok", value: { users, page: answered, total } };
}

/** Number of pages for a total; an empty list still has the one (empty) page. */
export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / PAGE_SIZE));

/** Lower case, without diacritics, single spaces: "Čorić" is found by "coric" and by "ČORIĆ". */
export function normalizeSearch(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLocaleLowerCase("hr").replace(/\s+/g, " ").trim();
}

const nameOf = (name: PersonName): string => (name === null ? "" : `${name.givenName} ${name.familyName}`);

/** Every word of the query must start a word of the name (either order); an empty query keeps everyone. */
export function matchesSearch(user: InstitutionUser, query: string): boolean {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const own = normalizeSearch(nameOf(user.name)).split(" ").filter(Boolean);
  return words.every((word) => own.some((part) => part.startsWith(word)));
}

/** Search and role filter on the page read. `role` null is every role; a user with several roles matches each. */
export function filterUsers(users: readonly InstitutionUser[], query: string, role: UserRole | null): InstitutionUser[] {
  return users.filter((user) => (role === null || user.roles.includes(role)) && matchesSearch(user, query));
}

/** Users without any role (not yet given one) are shown too; their roles list is empty. */
export const hasNoRole = (user: InstitutionUser): boolean => user.roles.length === 0;

/** Counts per role on the given users (a user with two roles is counted in both). */
export function roleCounts(users: readonly InstitutionUser[]): Record<UserRole, number> {
  const counts: Record<UserRole, number> = { admin: 0, network_engineer: 0, teacher: 0, student: 0 };
  for (const user of users) for (const role of user.roles) counts[role] += 1;
  return counts;
}
