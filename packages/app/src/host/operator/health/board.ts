import type { Status, Tone } from "@ductura/ui";

import { STATUS_WORDS } from "../level-words.hr";
import { topologyNodes, type NodeId, type NodeState } from "../topology/view";
import { healthMessages as t } from "./messages.hr";
import type { SystemHealth } from "./read";
import { allWorking, countGroups, countParts, type CountKey, type PartCounts } from "./summary";
import { versionWarnings, WEB_VERSION } from "./versions";

/** One part of the system as a card: its sign, its state in a word and what it needs (OP-EKRAN-STANJE). */
export type PartCard = { readonly id: NodeId; readonly label: string; readonly status: Status; readonly word: string; readonly needs: string };

/** A tile at the top of the page: a headline, a muted line and the state that picks its colour (with its word). */
export type BoardTile = { readonly value: string; readonly detail?: string; readonly tone?: Tone; readonly state?: string };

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
  const counts = countParts(partCards(data).map((c) => c.status));
  const value = countsText(counts);
  if (down > 0) return { value, detail: t.board.downCount.replace("{count}", count(down + degraded)), tone: "critical", state: t.board.disturbed };
  if (degraded > 0) return { value, detail: t.board.downCount.replace("{count}", count(degraded)), tone: "high", state: t.board.degraded };
  // Parts never checked keep the summary from saying "all in order": it names the counts and wears no "ok" colour.
  if (!allWorking(counts)) return { value, tone: "medium", state: t.board.stateUnchecked };
  return { value: STATUS_WORDS.ok, detail: t.board.allWork, tone: "ok" };
}

/** "5 radi, 2 nije provjereno": the non-empty groups in words, the same text the split bar's legend shows. Inside a group the spaces do not break, so a narrow tile wraps only after a comma, never between a number and its word. */
export function countsText(counts: PartCounts): string {
  return countGroups(counts).map((g) => t.board.counts[g.key].replace("{count}", count(g.count)).replace(/ /g, "\u00a0")).join(", ");
}

/** The split bar: one segment per non-empty group (working, not checked, failing), each with its word and count. */
export function partsBar(data: SystemHealth): { key: CountKey; count: number; text: string }[] {
  return countGroups(countParts(partCards(data).map((c) => c.status))).map((g) => ({ ...g, text: t.board.counts[g.key].replace("{count}", count(g.count)) }));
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
