import { describe, expect, it } from "vitest";

import { CONSULT_EVENT, CONSULT_WAIT_MS, requestConsult, takeConsult } from "./consult-request";

describe("consult request", () => {
  it("tells a mounted panel through the event and keeps the part for one take", () => {
    const target = new EventTarget();
    let heard = 0;
    target.addEventListener(CONSULT_EVENT, () => { heard += 1; });
    requestConsult("records", target, 1000);
    expect(heard).toBe(1);
    expect(takeConsult(1000 + 10)).toBe("records");
    expect(takeConsult(1000 + 10)).toBeNull();
  });

  it("lets a panel that mounts later take the request, but not after the wait", () => {
    const target = new EventTarget();
    requestConsult("slots", target, 0);
    expect(takeConsult(CONSULT_WAIT_MS)).toBe("slots");
    requestConsult("slots", target, 0);
    expect(takeConsult(CONSULT_WAIT_MS + 1)).toBeNull();
  });

  it("keeps only the newest request", () => {
    const target = new EventTarget();
    requestConsult("slots", target, 0);
    requestConsult("records", target, 5);
    expect(takeConsult(6)).toBe("records");
  });
});
