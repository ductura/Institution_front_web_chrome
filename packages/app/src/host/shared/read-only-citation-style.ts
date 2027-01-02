// ED-FAK-02: the six original choices work on either server. Only the server
// advertising a new style in its institution catalogue accepts it on writes.
export const readOnlyCitationStyle = (value: unknown, advertised: readonly string[] = []) =>
  (value === "harvard" || value === "iso690") && !advertised.includes(value);
