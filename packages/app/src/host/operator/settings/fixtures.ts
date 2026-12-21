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
/** The application administrator's own standing: the only account that writes the network and security level. */
export const APP_ADMIN = () => vectorBody("app-admin.me.get", "granted");
/** The contract's catalogue, with the idle limit also a key of the institution's level (ARH-S5) or, `false`, of the network level alone. */
export const catalogueWithInstitution = (institution = true) => {
  const catalogue = structuredClone(CATALOGUE()) as { keys: { key: string; levels: string[] }[] };
  catalogue.keys.find((key) => key.key === "network.session_idle_minutes")!.levels = [...(institution ? ["institution"] : []), "network_security"];
  return catalogue;
};
/** Invented: the institution holds no network row yet and inherits 60 minutes, bound to 30..90 by the network level. */
export const INSTITUTION = () => ({
  level: "institution", course: null, values: [],
  inherited: [{ key: "network.session_idle_minutes", value: 60, source: "network_security", bound: { min: 30, max: 90 } }],
});
export const SAVED = () => vectorBody("settings.values.put", "saved");

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** The answer of one vector as the server sends it (status and body). */
export function answerOf(route: string, name: string): Response {
  const found = (vectors as Vector[]).find((vector) => vector.route === route && vector.name === name);
  if (found === undefined) throw new Error(`no vector ${route} ${name}`);
  return json(found.response.body, found.response.status);
}
