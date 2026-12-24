/**
 * NF-O-STRANICE-PRAVA: the log of actions (institution.admin-actions-second.page.get), the problem reports and the
 * institution's display mark serve the faculty, not the operator, so they live in the administrator's
 * shell under /ustanova (src/routes.ts lists them through the administrator's navigation).
 */
export const ACTION_LOG = "/ustanova/dnevnik-radnji";
export const PROBLEM_REPORTS = "/ustanova/prijave-problema";
/** WEB-USTANOVA-ZNAK: the display mark of the institution, read and saved by the faculty's administrator. */
export const INSTITUTION_BRANDING = "/ustanova/znak-ustanove";
/** F4-PM2-R16 (E2): the operator's system state, the events of the system and the confirmation of the security key. */
export const SYSTEM_HEALTH = "/operater/stanje-sustava";
export const SYSTEM_EVENTS = "/operater/dogadaji";
/**
 * NF-O-DNEVNIK-WEB: the operator's log of the system's actions (ops.action-log.get), with filters by institution,
 * action, subject, person and period. ARH-E8: the one page over that route (the console's log was folded in).
 */
export const OPERATOR_LOG = "/operater/dnevnik-operatera";
export const SECURITY_KEY = "/operater/sigurnosni-kljuc";
/** NF-O-ALARMI-WEB: the open alarms and the incidents, linked from the state of the system. */
export const ALARMS = "/operater/alarmi";
/** WEB-OP-SESIJE-UZIVO: the live sessions, for the operator (every institution) and the faculty's administrator (their own). */
export const LIVE_SESSIONS = "/operater/aktivne-sesije";
/** MI-ALATI-WEB: the audited diagnostic and repair tools, for the network engineer and the faculty's administrator. */
export const OPERATOR_TOOLS = "/operater/alati";
/** OPR-TOP-1: the system topology, its own page again (a diagram of the parts and how they depend on each other). */
export const SYSTEM_TOPOLOGY = "/operater/topologija";
/** DIZ-INFRA: the board of the servers' load, for whoever holds the grant "infrastruktura" (the server decides). */
export const INFRASTRUCTURE = "/operater/infrastruktura";
/** MI-POSTAVKE: the network engineer's settings in one place (own, security key, network and security level, IP rules). */
export const OPERATOR_SETTINGS = "/operater/postavke";
/** MI-UPUTE: the network engineer's handbook (text only). */
export const OPERATOR_GUIDE = "/operater/upute";
/** OPER-PREKIDAC: the one switch of the whole system (ops.app-state), for the operator alone. */
export const APP_SWITCH = "/operater/prekidac-aplikacije";
/** OPER-INFRA-DODJELA: the operator grants and revokes the permission "infrastruktura" (ops.infrastructure-permissions). */
export const INFRASTRUCTURE_PERMISSION = "/operater/dopustenje-infrastruktura";

/**
 * Old /operater addresses: the three faculty pages that moved to /ustanova, and the console's log of actions,
 * merged into the operator's log (ARH-E8). An old link or bookmark is forwarded to the page's new address (and
 * there the page's own access holds). Not pages of their own.
 */
export const MOVED_FROM_OPERATOR: Readonly<Record<string, string>> = {
  "/operater/dnevnik-konzole": OPERATOR_LOG,
  "/operater/dnevnik-radnji": ACTION_LOG,
  "/operater/prijave-problema": PROBLEM_REPORTS,
  "/operater/znak-ustanove": INSTITUTION_BRANDING,
};

/** The new address of a moved page's old one, else null (own keys only, so no inherited name ever matches). */
export function movedFromOperator(route: string): string | null {
  return Object.hasOwn(MOVED_FROM_OPERATOR, route) ? MOVED_FROM_OPERATOR[route] ?? null : null;
}
/** LM-POPRAVI-ADMIN-WEB-LOGIKA: the application administrator's per-faculty switch of Lekta's repair in the editor. */
export const EDITOR_REPAIR = "/operater/lektin-popravak";
/** ARH-D3 (D-301): the platform's lawyer decides on the legal addenda the institutions propose. */
export const LEGAL_ADDENDUM_PROPOSALS = "/operater/pravni-dodaci";
