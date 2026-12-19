import { describe, expect, it } from "vitest";

import type { SystemHealth } from "../health/read";
import { needsText, topologyModel } from "./model";

const health = { status: "ok", state: "ok", apiVersion: "1.0.0" } as SystemHealth["health"];
const caps = { database: "ok", storage: "ok", signing: "nedostupno", queue: "nije_konfigurirano" } as const;
const ready = (c: object) => ({ health, ready: { status: "ready", capabilities: c }, notReady: null }) as unknown as SystemHealth;
const find = (m: ReturnType<typeof topologyModel>, id: string) => m.nodes.find((n) => n.id === id)!;

describe("model topologije", () => {
  it("daje osam dijelova i svako stanje s riječju, ne samo bojom", () => {
    const m = topologyModel(ready(caps));
    expect(m.nodes.map((n) => n.id)).toEqual(["web", "srv", "database", "storage", "queue", "email", "signing", "aai"]);
    expect(find(m, "database")).toMatchObject({ state: "ok", word: "Radi" });
    expect(find(m, "storage")).toMatchObject({ state: "ok", word: "Radi" });
    const slow = topologyModel({ ...ready(caps), health: { ...health, state: "degraded" } });
    expect(find(slow, "srv")).toMatchObject({ state: "slow", word: "Smanjeno" });
    expect(find(m, "signing")).toMatchObject({ state: "down", word: "Nedostupno" });
    expect(find(m, "queue")).toMatchObject({ state: "unknown", word: "Nije postavljeno" });
    for (const n of m.nodes) expect(n.word.length).toBeGreaterThan(0);
  });

  it("što poslužitelj ne javlja (e-pošta, AAI, nespreman poslužitelj) je nepoznato, nikad 'radi'", () => {
    const m = topologyModel({ health, ready: null, notReady: "not_ready" });
    for (const id of ["email", "aai", "database", "storage", "queue"]) expect(find(m, id)).toMatchObject({ state: "unknown", word: "Nije provjereno" });
    expect(find(m, "srv").state).toBe("slow");
  });

  it("veze i odredišta: SRV ovisi o ostalima, pozadinski poslovi vode na infrastrukturu", () => {
    const m = topologyModel(ready(caps));
    expect(m.edges).toContainEqual({ from: "web", to: "srv" });
    expect(m.edges).toContainEqual({ from: "srv", to: "email" });
    expect(m.edges.filter((e) => e.from === "srv")).toHaveLength(6);
    expect(find(m, "queue").path).toBe("/operater/infrastruktura");
    expect(find(m, "aai").path).toBe("/operater/stanje-sustava");
    expect(needsText(find(m, "database"), (id) => id)).toBe("Ne ovisi o drugim dijelovima");
    expect(needsText(find(m, "web"), (id) => id)).toBe("Ovisi o: srv");
  });
});


