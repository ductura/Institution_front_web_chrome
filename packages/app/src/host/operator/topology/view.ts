import { topologyMessages as t } from "./messages.hr";
import type { SystemHealth } from "../health/read";

export type NodeState = keyof typeof t.states | "unknown";
export type NodeId = keyof typeof t.nodes;
export type TopologyNode = { readonly id: NodeId; readonly label: string; readonly state: NodeState; readonly stateLabel: string; readonly dependsOn: readonly NodeId[] };

/** Edges of the system: who needs whom. Fixed by the architecture, not read from the server. */
const DEPENDS: Readonly<Record<NodeId, readonly NodeId[]>> = {
  web: ["srv"],
  srv: ["database", "queue", "storage", "signing", "aai"],
  database: [],
  queue: [],
  storage: [],
  signing: [],
  aai: [],
};
const ORDER: readonly NodeId[] = ["web", "srv", "database", "queue", "storage", "signing", "aai"];

function node(id: NodeId, state: NodeState): TopologyNode {
  return { id, label: t.nodes[id], state, stateLabel: state === "unknown" ? t.notReported : t.states[state], dependsOn: DEPENDS[id] };
}

/**
 * One node per component. WEB is "ok" because this page was served; SRV answers (the health probe was read), and is
 * "degraded" when it says so or is not ready. A part the server does not report is "unknown", never filled in as "ok".
 * AAI is not part of the health contract, so it is always "unknown" until the server reports it.
 */
export function topologyNodes(data: SystemHealth): TopologyNode[] {
  const caps = data.ready?.capabilities;
  const srv: NodeState = data.notReady !== null || data.health.state === "degraded" ? "degraded" : "ok";
  const state: Record<NodeId, NodeState> = {
    web: "ok",
    srv,
    database: caps?.database ?? data.health.state ?? "unknown",
    queue: caps?.queue ?? "unknown",
    storage: caps?.storage ?? "unknown",
    signing: caps?.signing ?? "unknown",
    aai: "unknown",
  };
  return ORDER.map((id) => node(id, state[id]));
}

export function dependsOnLabel(n: TopologyNode): string {
  return n.dependsOn.length === 0 ? t.none : n.dependsOn.map((id) => t.nodes[id]).join(", ");
}
