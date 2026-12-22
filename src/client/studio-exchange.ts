import { createApi } from "./api";
import { isClip } from "./audio-check";
import type { KeyedSend } from "./keyed-send";
import { pagePerson } from "./page-person";

type Version = { id: string; revision: number };
type Passage = { nodeId: string; quote: string };
type Side = "lead" | "second";
type Audio = Passage & { lane: "audio"; note: string; audio: string };
type Reflection = { lane: "portfolio"; period: string; skill: string; text: string };
type Pair = Passage & { lane: "mentors"; topic: string; lead: string };
export type AudioItem = Audio & Version & { own: boolean };
export type PrivateItem = Omit<Reflection, "lane"> & Version & { lane: "private" };
export type PortfolioItem = Reflection & Version & { feedback: string };
export type MentorItem = Pair & Version & {
  second: string; proposal: string; objection: string; final: string;
  history?: { proposal: string; proposedBy: Side; objection: string }[];
  side: Side; otherName: string; proposedBy: Side | "";
};
export type ExchangeItem = AudioItem | PortfolioItem | PrivateItem | MentorItem;
export type Lane = ExchangeItem["lane"];
export type ExchangeFeed = { items: ExchangeItem[]; candidates: { id: string; name: string }[] };
export type ExchangeCommand =
  | ({ op: "create" } & (Audio | Reflection | Omit<PrivateItem, keyof Version> | (Pair & { otherId: string })))
  | (Version & { lane: "audio" | "portfolio"; op: "revoke" })
  | (Version & { lane: "private"; op: "share" | "revoke" })
  | (Version & { lane: "portfolio"; op: "withdraw" })
  | (Version & { lane: "portfolio"; op: "feedback"; text: string })
  | (Version & { lane: "mentors"; op: "second" | "propose" | "return"; text: string })
  | (Version & { lane: "mentors"; op: "approve" });

type Failure = "denied" | "signedOut" | "unknown";
const failure = (status: number | undefined): Failure =>
  status === 401 ? "signedOut" : status === 403 || status === 404 ? "denied" : "unknown";

export async function readExchange(documentId: string, lane: Lane, current: () => boolean):
Promise<{ kind: "ok"; data: ExchangeFeed } | { kind: Failure }> {
  if (!current()) return { kind: "signedOut" };
  const person = pagePerson();
  const result = await createApi()("work.studio-exchange.get", {
    params: { documentId, lane }, query: undefined, body: undefined,
  }).catch(() => null);
  if (!current() || person !== pagePerson()) return { kind: "signedOut" };
  if (!result?.ok) return { kind: failure(result?.status) };
  const data: ExchangeFeed = result.body;
  if ((lane !== "mentors" && data.candidates.length) ||
    data.items.some(item => item.lane !== lane || (item.lane === "audio" && !isClip(item.audio)))) {
    return { kind: "unknown" };
  }
  return { kind: "ok", data };
}

/** Only a new entry (`create`) can be recorded twice, so only it takes the key; the rest name an id and a revision. */
export async function writeExchange(documentId: string, command: ExchangeCommand, current: () => boolean, keyed?: KeyedSend):
Promise<"ok" | Failure | "invalid" | "conflict"> {
  if (!current()) return "signedOut";
  const person = pagePerson();
  if (command.lane === "audio" && command.op === "create" && !isClip(command.audio)) return "invalid";
  const send = (body: ExchangeCommand & { requestKey?: string }) => createApi()("work.studio-exchange.post", {
    params: { documentId, lane: command.lane }, query: undefined, body,
  });
  const result = await (keyed && command.op === "create"
    ? keyed(requestKey => send({ ...command, requestKey }))
    : send(command)).catch(() => null);
  if (!current() || person !== pagePerson()) return "signedOut";
  if (result?.ok && result.body.saved) return "ok";
  // A refusal after a lost answer does not say whether the first one was saved.
  if (result && !result.ok && "unconfirmed" in result && result.unconfirmed && result.status !== 401) return "unknown";
  if (result?.status === 409) return "conflict";
  if (result?.status === 422 || result?.status === 413) return "invalid";
  return failure(result?.status);
}
