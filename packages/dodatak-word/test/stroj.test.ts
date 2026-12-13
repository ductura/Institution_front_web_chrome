// PROC-DODATAK-WORD: the pane's state with a fake Office, a fake server and a hand-driven clock.
// Invented text, codes and identifiers only.
import { describe, expect, it } from "vitest";

import { documentOf } from "../src/office";
import { readKept, writeKept, type KeyValue } from "../src/pohrana";
import type { Call } from "../src/posluzitelj";
import { INTERVAL_MS, MIN_GAP_MS } from "../src/snimka";
import { Pane, RETRY_MS, type Clock } from "../src/stroj";
import { fakeWord } from "./lazni-office";

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const URL_A = "https://izmisljeno.example/Seminar.docx";
const PAIRED: Answer = { ok: true, status: 200, body: { token: "izmisljeni-token", linkId: "l1", assignmentId: "a1", source: "addin_word" } };

function manualClock() {
  let now = 0;
  let timers: { at: number; run: () => void; id: number }[] = [];
  let next = 0;
  const clock: Clock = {
    now: () => now,
    later(run, ms) {
      const id = next++;
      timers.push({ at: now + ms, run, id });
      return () => { timers = timers.filter((t) => t.id !== id); };
    },
  };
  return {
    clock,
    pending: () => timers.length,
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (due === undefined) break;
        timers = timers.filter((t) => t.id !== due.id);
        now = due.at;
        due.run();
        await flush();
      }
      now = end;
    },
  };
}

async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

function memory(): KeyValue {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

function server(records: (Answer | Error)[] = []) {
  const sent: { token: string; body: unknown }[] = [];
  const pairs: unknown[] = [];
  let pairAnswer: Answer | Error = PAIRED;
  let n = 0;
  const pairingCall = () => (async (_id: string, input: { body: unknown }) => {
    pairs.push(input.body);
    if (pairAnswer instanceof Error) throw pairAnswer;
    return pairAnswer;
  }) as unknown as Call;
  const linkCall = (token: string) => (async (_id: string, input: { body: unknown }) => {
    sent.push({ token, body: input.body });
    const answer = records.shift() ?? { ok: true, status: 201, body: { recordId: `r${++n}`, source: "addin_word", receivedAt: "2026-12-13T10:00:00.000Z" } };
    if (answer instanceof Error) throw answer;
    return answer;
  }) as unknown as Call;
  return { sent, pairs, pairingCall, linkCall, setPair: (a: Answer | Error) => { pairAnswer = a; } };
}

function setup(options: { text?: string; url?: string; events?: boolean; records?: (Answer | Error)[]; storage?: KeyValue } = {}) {
  const fake = fakeWord({ text: options.text ?? "Izmišljeni uvod.", url: options.url ?? URL_A, events: options.events });
  const time = manualClock();
  const api = server(options.records);
  const storage = options.storage ?? memory();
  const pane = new Pane({ document: documentOf(fake.office, fake.word), storage, pairingCall: api.pairingCall, linkCall: api.linkCall, clock: time.clock });
  return { fake, time, api, storage, pane };
}

describe("pairing", () => {
  it("never sends a mistyped code, and says a wrong code from an unreachable server", async () => {
    const { pane, api } = setup();
    await pane.submitCode("ABC");
    expect(pane.getState()).toMatchObject({ phase: "unpaired", codeError: "invalid" });
    expect(api.pairs).toEqual([]);
    api.setPair({ ok: false, status: 404, code: "not_found" });
    await pane.submitCode("abcd-efgh");
    expect(pane.getState()).toMatchObject({ phase: "unpaired", codeError: "wrong" });
    expect(api.pairs).toEqual([{ code: "ABCDEFGH", application: "word" }]);
    api.setPair(new Error("offline"));
    await pane.submitCode("ABCDEFGH");
    expect(pane.getState()).toMatchObject({ phase: "unpaired", codeError: "unavailable" });
  });

  it("sends a snapshot right after pairing, with the token only on the record route, and keeps the link for this document", async () => {
    const { pane, api, time, storage } = setup({ text: "Prvi\rDrugi" });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(pane.getState()).toMatchObject({ phase: "paired", recording: "recording" });
    expect(api.sent).toEqual([{ token: "izmisljeni-token", body: { kind: "snapshot", trigger: "interval", text: "Prvi\nDrugi" } }]);
    expect(pane.getState().sent).toEqual([{ recordId: "r1", receivedAt: "2026-12-13T10:00:00.000Z", characters: 10, trigger: "interval" }]);
    expect(readKept(storage, URL_A).link).toEqual({ token: "izmisljeni-token", linkId: "l1", assignmentId: "a1" });
  });
});

describe("snapshots", () => {
  it("sends every two minutes only while the text changes", async () => {
    const { pane, api, time, fake } = setup();
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(api.sent).toHaveLength(1);
    await time.advance(INTERVAL_MS);
    expect(api.sent).toHaveLength(1);
    expect(fake.reads).toBe(1);
    fake.text = "Izmišljeni uvod. Druga rečenica.";
    fake.change();
    await time.advance(INTERVAL_MS);
    expect(api.sent).toHaveLength(2);
    expect(api.sent[1]?.body).toMatchObject({ text: "Izmišljeni uvod. Druga rečenica." });
  });

  it("without change events compares the text instead, and still reads only the body", async () => {
    const { pane, api, time, fake } = setup({ events: false });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    await time.advance(INTERVAL_MS);
    expect(api.sent).toHaveLength(1);
    fake.text = "Promijenjeno.";
    await time.advance(INTERVAL_MS);
    expect(api.sent).toHaveLength(2);
  });

  it("never sends two inside 10 s: a 429 waits the gap and sends the same text again", async () => {
    const { pane, api, time } = setup({ records: [{ ok: false, status: 429, code: "too_many_attempts" }] });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(api.sent).toHaveLength(1);
    expect(pane.getState().sent).toEqual([]);
    await time.advance(MIN_GAP_MS - 1);
    expect(api.sent).toHaveLength(1);
    await time.advance(1);
    expect(api.sent).toHaveLength(2);
    expect(pane.getState().sent).toHaveLength(1);
  });

  it("a broken connection is waiting, never sent, and the same text goes out on the next try", async () => {
    const { pane, api, time } = setup({ records: [new Error("offline")] });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(pane.getState()).toMatchObject({ recording: "waiting", sent: [] });
    await time.advance(RETRY_MS);
    expect(pane.getState()).toMatchObject({ recording: "recording" });
    expect(pane.getState().sent).toHaveLength(1);
    expect(api.sent).toHaveLength(2);
  });

  it("does not send a text over the bound and does not cut it", async () => {
    const { pane, api, time } = setup({ text: "x".repeat(1_000_001) });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(pane.getState()).toMatchObject({ phase: "paired", recording: "tooLong" });
    expect(api.sent).toEqual([]);
  });

  it("a refused snapshot is said and not sent again until the text changes", async () => {
    const { pane, api, time, fake } = setup({ records: [{ ok: false, status: 422, code: "invalid_input" }] });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(pane.getState().recording).toBe("refused");
    await time.advance(INTERVAL_MS);
    expect(api.sent).toHaveLength(1);
    fake.text = "Novo.";
    fake.change();
    await time.advance(INTERVAL_MS);
    expect(api.sent).toHaveLength(2);
    expect(pane.getState().recording).toBe("recording");
  });
});

describe("ending the link", () => {
  it("ended here: the token is forgotten at once, the listeners stop and nothing more is sent", async () => {
    const { pane, api, time, fake, storage } = setup();
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    await pane.disconnect();
    expect(pane.getState()).toMatchObject({ phase: "unpaired", ended: "here" });
    expect(readKept(storage, URL_A).link).toBeNull();
    expect(fake.handlers.size).toBe(0);
    fake.text = "Poslije prekida.";
    await time.advance(INTERVAL_MS * 3);
    expect(api.sent).toHaveLength(1);
    expect(time.pending()).toBe(0);
  });

  it("a 401 (ended in Ductura) forgets the link and says so", async () => {
    const { pane, time, storage } = setup({ records: [{ ok: false, status: 401, code: "unauthorized" }] });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(pane.getState()).toMatchObject({ phase: "unpaired", ended: "revoked" });
    expect(readKept(storage, URL_A).link).toBeNull();
  });
});

describe("an answer of an ended link", () => {
  it("never stops the next link from sending", async () => {
    const fake = fakeWord();
    const time = manualClock();
    let release!: () => void;
    const late = new Promise<void>((resolve) => { release = resolve; });
    const sent: string[] = [];
    let n = 0;
    const linkCall = (token: string) => (async () => {
      sent.push(token);
      if (token === "prvi") await late;
      return { ok: true, status: 201, body: { recordId: `r${++n}`, source: "addin_word", receivedAt: "2026-12-13T10:00:00.000Z" } };
    }) as unknown as Call;
    let pairs = 0;
    const pairingCall = () => (async () => ({ ok: true, status: 200, body: { token: ++pairs === 1 ? "prvi" : "drugi", linkId: "l", assignmentId: "a", source: "addin_word" } })) as unknown as Call;
    const pane = new Pane({ document: documentOf(fake.office, fake.word), storage: null, pairingCall, linkCall, clock: time.clock });
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(sent).toEqual(["prvi"]);
    await pane.disconnect();
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(sent).toEqual(["prvi", "drugi"]);
    release();
    await flush();
    expect(pane.getState().sent.map((e) => e.recordId)).toEqual(["r1"]);
    fake.change();
    await time.advance(INTERVAL_MS);
    expect(sent).toEqual(["prvi", "drugi", "drugi"]);
  });
});

describe("reopening", () => {
  it("goes on with the kept link of the same document, and another document is not linked", async () => {
    const storage = memory();
    writeKept(storage, URL_A, { link: { token: "kept", linkId: "l1", assignmentId: "a1" }, sent: [] });
    const same = setup({ storage });
    expect(same.pane.getState().phase).toBe("paired");
    await flush();
    await same.time.advance(0);
    expect(same.api.sent).toEqual([{ token: "kept", body: expect.objectContaining({ kind: "snapshot" }) }]);
    const other = setup({ storage, url: "https://izmisljeno.example/Drugi.docx" });
    expect(other.pane.getState().phase).toBe("unpaired");
    await other.time.advance(INTERVAL_MS);
    expect(other.api.sent).toEqual([]);
    expect(other.fake.reads).toBe(0);
  });

  it("an unsaved document keeps nothing on the device", async () => {
    const storage = memory();
    const { pane, time } = setup({ storage, url: "" });
    expect(pane.getState().unsaved).toBe(true);
    await pane.submitCode("ABCDEFGH");
    await time.advance(0);
    expect(storage.getItem("ductura.dodatak-word.v1")).toBeNull();
  });
});
