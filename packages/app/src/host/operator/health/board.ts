import type { Status, Tone } from "@ductura/ui";

import { STATUS_WORDS } from "../level-words.hr";
import { topologyNodes, type NodeId, type NodeState } from "../topology/view";
import { healthMessages as t } from "./messages.hr";
import type { SystemHealth } from "./read";
import { versionWarnings, WEB_VERSION } from "./versions";

/** One part of the system as a card: its sign, its state in a word and what it needs (OP-EKRAN-STANJE). */
export type PartCard = { readonly id: NodeId; readonly label: string; readonly status: Status; readonly word: string; readonly needs: string };

/** A tile at the top of the page: a headline, a muted line and the state that picks its colour (with its word). */
export type BoardTile = { readonly value: string; readonly detail?: string; readonly tone?: Tone };

const STATE: Record<NodeState, { status: Status; word: string }> = {
  ok: { status: "ok", word: STATUS_WORDS.ok },
  degraded: { status: "down", word: t.board.degraded },
  nedostupno: { status: "down", word: STATUS_WORDS.nedostupno },
  nije_konfigurirano: { status: "unknown", word: STATUS_WORDS.nije_konfigurirano },
  unknown: { status: "unknown", word: STATUS_WORDS.nije_provjereno },
};

/** Every part in the fixed order of the architecture; a part the server does not report is "not checked", never "works". */
export function partCards(data: SystemHealth): PartCard[] {
  return topologyNodes(data).map((node) => ({
    id: node.id,
    label: t.parts[node.id],
    ...STATE[node.state],
    needs: node.dependsOn.length === 0 ? t.board.needsNothing : t.board.needs.replace("{parts}", node.dependsOn.map((id) => t.parts[id]).join(", ")),
  }));
}

const count = (n: number) => String(n);

/** The overall state: a server that is not ready or shutting down leads, then a part that is down, then a degraded one. */
export function overallTile(data: SystemHealth): BoardTile {
  if (data.notReady === "draining") return { value: t.board.draining, detail: t.draining, tone: "critical" };
  if (data.notReady !== null) return { value: t.board.notReady, detail: t.board.notReadyDetail, tone: "critical" };
  const parts = topologyNodes(data);
  const down = parts.filter((p) => p.state === "nedostupno").length;
  const degraded = parts.filter((p) => p.state === "degraded").length;
  if (down > 0) return { value: t.board.disturbed, detail: t.board.downCount.replace("{count}", count(down + degraded)), tone: "critical" };
  if (degraded > 0) return { value: t.board.degraded, detail: t.board.downCount.replace("{count}", count(degraded)), tone: "high" };
  return { value: STATUS_WORDS.ok, detail: t.board.allWork, tone: "ok" };
}

/** How many parts work out of all of them; the ones not checked are named in the muted line, not counted as working. */
export function partsTile(data: SystemHealth): BoardTile {
  const cards = partCards(data);
  const working = cards.filter((c) => c.status === "ok").length;
  const down = cards.filter((c) => c.status === "down").length;
  const unknown = cards.length - working - down;
  const value = t.board.ofTotal.replace("{count}", count(working)).replace("{total}", count(cards.length));
  const detail = unknown > 0 ? t.board.notChecked.replace("{count}", count(unknown)) : undefined;
  const tone: Tone = down === 0 ? "ok" : cards.some((c) => c.word === STATUS_WORDS.nedostupno) ? "critical" : "high";
  return detail === undefined ? { value, tone } : { value, detail, tone };
}

/** The server's version; a pair this application does not expect is "high", one that cannot be compared has no colour. */
export function versionTile(data: SystemHealth): BoardTile {
  const { health } = data;
  const warnings = versionWarnings(health);
  const value = health.serverVersion ?? t.board.none;
  const detail = t.board.versionDetail.replace("{api}", health.apiVersion ?? t.board.none).replace("{web}", WEB_VERSION);
  if (warnings.includes("clientTooOld") || warnings.includes("apiMajorDiffers")) return { value, detail, tone: "high" };
  return warnings.includes("cannotCompare") ? { value, detail } : { value, detail, tone: "ok" };
}
