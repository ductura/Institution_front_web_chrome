// An invented issuer for the built host: the page middleware reads OIDC_ISSUER when `next start` runs
// (playwright.config.ts gives it, http-zaglavlja.spec.ts reads the policy). The path shows that only the origin counts.
export const ISSUER = "https://izdavatelj.invalid/putanja";
