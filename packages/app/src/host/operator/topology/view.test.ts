import { describe, expect, it } from "vitest";

import type { SystemHealth } from "../health/read";
import { dependsOnLabel, topologyNodes } from "./view";

const health = { status: "ok", state: "ok", apiVersion: "1.0.0" } as SystemHealth["health"];
const caps = { database: "ok", storage: "ok", signing: "nedostupno", queue: "nije_konfigurirano" } as const;
const stateOf = (nodes: ReturnType<typeof topologyNodes>, id: string) => nodes.find((n) => n.id === id)?.state;

describe("topologija sustava", () => {
  it("daje svih sedam komponenti sa stanjem iz health ugovora", () => {
    const nodes = topologyNodes({ health, ready: { status: "ready", capabilities: caps }, notReady: null });
    expect(nodes.map((n) => n.id)).toEqual(["web", "srv", "database", "queue", "storage", "signing", "aai"]);
    expect(stateOf(nodes, "signing")).toBe("nedostupno");
    expect(stateOf(nodes, "queue")).toBe("nije_konfigurirano");
    expect(stateOf(nodes, "storage")).toBe("ok");
  });

  it("što poslužitelj ne javlja (AAI, usluge bez spremnosti) je nepoznato, nikad 'u redu'", () => {
    const nodes = topologyNodes({ health, ready: null, notReady: "not_ready" });
    expect(stateOf(nodes, "aai")).toBe("unknown");
    expect(stateOf(nodes, "storage")).toBe("unknown");
    expect(stateOf(nodes, "database")).toBe("unknown");
    expect(stateOf(nodes, "srv")).toBe("degraded");
    expect(nodes.find((n) => n.id === "aai")?.stateLabel).toBe("Poslužitelj to ne javlja");
  });

  it("SRV je smanjen kad to javi sam, a ovisnosti su navedene", () => {
    const nodes = topologyNodes({ health: { ...health, state: "degraded" }, ready: { status: "ready", capabilities: caps }, notReady: null });
    expect(stateOf(nodes, "srv")).toBe("degraded");
    expect(dependsOnLabel(nodes[0]!)).toBe("SRV (poslužitelj)");
    expect(dependsOnLabel(nodes[2]!)).toBe("ništa");
  });
});
