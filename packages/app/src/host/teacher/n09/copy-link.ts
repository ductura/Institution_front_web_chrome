import { type ReplayOrigin, pinReplay, replayLink } from "../../shared/replay-entry/entry";
import { n09Messages as m } from "./messages.hr";

/**
 * The address of one change of the replay that is open. It is the page's own route with the change's number, so opening it
 * goes through the same sign-in and the same check on the server. Only two hints travel on, each read anew and validated:
 * where the page returns to and the submitted version it is pinned to. Nothing else of the current address is copied.
 */
export function changeLink(at: { origin: string; pathname: string; search: string }, change: number): string {
  const params = new URLSearchParams(at.search);
  const one = (key: string) => { const all = params.getAll(key); return all.length === 1 ? all[0]! : null; };
  const from = one("iz");
  const origin: ReplayOrigin = from !== null && Object.hasOwn(m.back, from) ? from as ReplayOrigin : "work";
  const pin = one("predano");
  const revision = pin !== null && /^(0|[1-9]\d{0,14})$/.test(pin) ? Number(pin) : undefined;
  return at.origin + pinReplay(replayLink(at.pathname, origin, { kind: "step", index: change }), revision);
}
