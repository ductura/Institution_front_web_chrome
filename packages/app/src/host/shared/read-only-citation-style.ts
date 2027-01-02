// ED-FAK-02: these styles may already be stored, but this client cannot send them yet.
export const readOnlyCitationStyle = (value: unknown): value is "harvard" | "iso690" =>
  value === "harvard" || value === "iso690";
