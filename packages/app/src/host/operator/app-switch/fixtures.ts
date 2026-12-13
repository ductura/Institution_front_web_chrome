// Invented answers for the switch tests: the contract's own vectors (no person, no real value).
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };

type Vector = { route: string; name: string; response: { status: number; body?: unknown } };

function vectorOf(route: string, name: string): Vector["response"] {
  const found = (vectors as Vector[]).find((vector) => vector.route === route && vector.name === name);
  if (found === undefined) throw new Error(`no vector ${route} ${name}`);
  return found.response;
}

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** The answer of one vector as the server sends it (status and body); throws when the vector is gone. */
export function answerOf(route: string, name: string): Response {
  const response = vectorOf(route, name);
  return json(response.body, response.status);
}
/** The body of one vector, so a test can change a copy of it. */
export function bodyOf(route: string, name: string): unknown {
  return structuredClone(vectorOf(route, name).body);
}
