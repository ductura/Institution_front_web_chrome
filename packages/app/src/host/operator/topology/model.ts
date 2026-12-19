import { STATUS_WORDS } from "../level-words.hr";
import { partCards } from "../health/board";
import type { SystemHealth } from "../health/read";
import { INFRASTRUCTURE, SYSTEM_HEALTH } from "../paths";
import { topologyPageMessages as t } from "./pageMessages.hr";
import { topologyNodes, type NodeId } from "./view";

/** The four states of a node: it works, it is slow (degraded), it is down, or nothing is known about it. */
export type TopoState = "ok" | "slow" | "down" | "unknown";
export type TopoId = NodeId | "email";
export type TopoTarget = "health" | "infrastructure";

export type TopoNode = {
  readonly id: TopoId;
  readonly label: string;
  readonly state: TopoState;
  /** The state in words: colour is never the only signal. */
  readonly word: string;
  readonly mark: string;
  readonly x: number;
  readonly y: number;
  readonly path: string;
  readonly target: string;
  readonly needs: readonly TopoId[];
};
export type TopoEdge = { readonly from: TopoId; readonly to: TopoId };
export type TopoModel = { readonly nodes: readonly TopoNode[]; readonly edges: readonly TopoEdge[] };

/** Size of the diagram's drawing board and of one node (SVG user units). */
export const BOARD = { width: 760, height: 380, nodeWidth: 220, nodeHeight: 48 } as const;

const MARKS: Record<TopoState, string> = { ok: "✓", slow: "!", down: "✕", unknown: "–" };

/** Fixed positions: the browser and the server on the left, what the server needs in one column on the right. */
const LAYOUT: readonly { id: TopoId; x: number; y: number }[] = [
  { id: "web", x: 10, y: 166 },
  { id: "srv", x: 270, y: 166 },
  { id: "database", x: 530, y: 10 },
  { id: "storage", x: 530, y: 70 },
  { id: "queue", x: 530, y: 130 },
  { id: "email", x: 530, y: 190 },
  { id: "signing", x: 530, y: 250 },
  { id: "aai", x: 530, y: 310 },
];

/** Who needs whom. The server's own dependencies come from the health model; the e-mail is added here. */
const EXTRA_NEEDS: Partial<Record<TopoId, readonly TopoId[]>> = { srv: ["email"] };
/** Where a click leads: the server's load for the parts that run on it, the health section for the rest. */
const TARGET: Record<TopoId, TopoTarget> = {
  web: "health", srv: "infrastructure", database: "infrastructure", storage: "health", email: "health", aai: "health", queue: "infrastructure", signing: "health",
};
const PATH: Record<TopoTarget, string> = { health: SYSTEM_HEALTH, infrastructure: INFRASTRUCTURE };

function stateOf(model: string): TopoState {
  if (model === "ok") return "ok";
  if (model === "degraded") return "slow";
  return model === "nedostupno" ? "down" : "unknown";
}

/**
 * The diagram's nodes and edges from the data the health page already reads (no new call). A part the server does
 * not report (the e-mail, AAI@EduHr) is "unknown", never "ok"; the word is the same as on the health page.
 */
export function topologyModel(data: SystemHealth): TopoModel {
  const reported = new Map(topologyNodes(data).map((n) => [n.id, n]));
  const words = new Map(partCards(data).map((c) => [c.id, c.word]));
  const nodes: TopoNode[] = LAYOUT.map(({ id, x, y }) => {
    const known = id === "email" ? undefined : reported.get(id);
    const state = known ? stateOf(known.state) : "unknown";
    const word = (id === "email" ? undefined : words.get(id)) ?? STATUS_WORDS.nije_provjereno;
    const needs = [...(known?.dependsOn ?? []), ...(EXTRA_NEEDS[id] ?? [])];
    return { id, label: t.nodes[id], state, word, mark: MARKS[state], x, y, path: PATH[TARGET[id]], target: t.targets[TARGET[id]], needs };
  });
  const edges = nodes.flatMap((n) => n.needs.map((to) => ({ from: n.id, to })));
  return { nodes, edges };
}

export function needsText(node: TopoNode, label: (id: TopoId) => string): string {
  return node.needs.length === 0 ? t.needsNothing : t.needs.replace("{parts}", node.needs.map(label).join(", "));
}
