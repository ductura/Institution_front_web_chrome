// ARH-G2: the generated client's own call type, narrowed to the operations a page uses. createApi() is assignable
// to it as it is, so no page needs a double cast over it (src/host/no-direct-api.test.ts fails on a new one).
import type { ApiOperationId, ApiResult, Input } from "@/client/api";

export type ApiCall<Ops extends ApiOperationId = ApiOperationId> = <Id extends Ops>(id: Id, input: Input<Id>) => Promise<ApiResult<Id>>;
