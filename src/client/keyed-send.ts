/**
 * How a host hands a write its request key (S9b). The client function builds the request; the host's function supplies
 * the key, repeats it after a lost answer and changes it after a settled one. It gives back the answer, or throws when
 * it is not known whether the write was recorded.
 */
export type KeyedSend = <R extends { readonly ok: true } | { readonly ok: false; readonly status: number; readonly code: string; readonly reason?: string }>(
  write: (requestKey: string) => Promise<R>,
) => Promise<R>;
