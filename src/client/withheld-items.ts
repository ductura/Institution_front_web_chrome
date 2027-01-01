/**
 * Withheld items of a legal hold (R-152): what is not shown in a procedure is itself on record, by its kind, its date
 * and the basis, never by its content. The administrator reads the items of a hold, also a released one, and records
 * one while the hold stands. A record is never changed or removed. Who recorded an item comes only as an internal id,
 * which the page never shows.
 */
import { createApi, type ApiOptions, type ApiResult } from "./api";
import { sendWithKey } from "../../packages/app/src/host/shared/actions/request-key";
import type { WriteOutcome } from "../../packages/app/src/host/shared/actions/write-outcome";
import type { MigrationOperations } from "./migration-contract-types.generated";

type WireItem = Extract<ApiResult<"institution.withheld-items.get">, { ok: true }>["body"]["items"][number];
export type WithheldItemType = WireItem["itemType"];
export type WithheldBasis = WireItem["basis"];
export type WithheldItem = Pick<WireItem, "itemType" | "basis" | "itemDate" | "recordedAt"> & { readonly id: string };
export type WithheldInput = Omit<MigrationOperations["institution.withheld-items.post"]["body"], "requestKey">;
type Posted = ApiResult<"institution.withheld-items.post">;

export type WithheldRead = { kind: "ok"; value: readonly WithheldItem[] } | { kind: "signedOut" | "denied" | "unavailable" };

/** The items in the server's order, oldest first; the same item twice is an answer the page does not trust. */
export async function fetchWithheldItems(holdId: string, options: ApiOptions = {}): Promise<WithheldRead> {
  let result: ApiResult<"institution.withheld-items.get">;
  try {
    result = await createApi(options)("institution.withheld-items.get", { params: { holdId }, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (!result.ok) return { kind: result.status === 401 ? "signedOut" : result.status === 403 ? "denied" : "unavailable" };
  const { items } = result.body;
  if (new Set(items.map((i) => i.itemId)).size !== items.length) return { kind: "unavailable" };
  return { kind: "ok", value: items.map(({ itemId, itemType, basis, itemDate, recordedAt }) => ({ id: itemId, itemType, basis, itemDate, recordedAt })) };
}

/**
 * Records one item. `shown` are the ids on the screen: two items may honestly have the same kind, date and basis, so
 * the same values are a repeat only while the first attempt has no known outcome.
 */
export function recordWithheldItem(holdId: string, input: WithheldInput, shown: ReadonlySet<string>, options: ApiOptions = {}): Promise<WriteOutcome<Posted>> {
  return sendWithKey<Posted>("institution.withheld-items.post", { holdId, ...input }, (requestKey) =>
    createApi(options)("institution.withheld-items.post", { params: { holdId }, query: undefined, body: { ...input, requestKey } }),
  { shown: { ids: shown, idOf: (result) => result.body.itemId } });
}
