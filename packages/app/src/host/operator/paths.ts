/** NF-7 OA-3 and OA-7: the operator's and the administrator's read-only pages (src/routes.ts lists them). */
export const ACTION_LOG = "/operater/dnevnik-radnji";
export const PROBLEM_REPORTS = "/operater/prijave-problema";
/** F4-PM2-R16 (E2): the operator's system state, the events of the system and the confirmation of the security key. */
export const SYSTEM_HEALTH = "/operater/stanje-sustava";
export const SYSTEM_EVENTS = "/operater/dogadaji";
export const SECURITY_KEY = "/operater/sigurnosni-kljuc";
/** WEB-USTANOVA-ZNAK: the display mark of the institution, for the operator and the administrator accounts. */
export const INSTITUTION_BRANDING = "/operater/znak-ustanove";
/** WEB-OP-SESIJE-UZIVO: the live sessions, for the operator (every institution) and the faculty's administrator (their own). */
export const LIVE_SESSIONS = "/operater/aktivne-sesije";
