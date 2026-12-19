// Invented answers for the settings tests: the contract's own vectors (no person, no real value).
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };

type Vector = { route: string; name: string; response: { status: number; body?: unknown } };

/** The body of one vector of the contract; throws when the vector is gone, so a test never runs on nothing. */
export function vectorBody(route: string, name: string): unknown {
  const found = (vectors as Vector[]).find((vector) => vector.route === route && vector.name === name);
  if (found === undefined) throw new Error(`no vector ${route} ${name}`);
  return found.response.body;
}

export const CATALOGUE = () => vectorBody("settings.catalogue.get", "catalogue");
export const OWN = () => vectorBody("settings.values.get", "personal");
export const NETWORK = () => vectorBody("settings.values.get", "network-security-bounded");
export const SAVED = () => vectorBody("settings.values.put", "saved");

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** The answer of one vector as the server sends it (status and body). */
export function answerOf(route: string, name: string): Response {
  const found = (vectors as Vector[]).find((vector) => vector.route === route && vector.name === name);
  if (found === undefined) throw new Error(`no vector ${route} ${name}`);
  return json(found.response.body, found.response.status);
}
