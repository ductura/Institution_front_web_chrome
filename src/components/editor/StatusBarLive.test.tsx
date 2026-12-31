import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SAVE_STATES } from "@ductura/ui";
import type { SyncState } from "@/domain/sync/states";

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase("hr") + text.slice(1);

const read = vi.hoisted(() => ({
  phase: "ready" as const,
  state: "SYNCED" as SyncState,
  awaitingReply: false,
  receiptVerified: false,
}));

vi.mock("./LocalDocument", () => ({
  useLocalSaveRead: () => read,
  useLocalStatus: () => ({ loading: false, words: 0 }),
}));

import StatusBarLive from "./StatusBarLive";


// INT-11: "na poslužitelju" follows the saver's own receipt check, not the state alone.
describe("StatusBarLive and the receipt check", () => {
  beforeEach(() => { read.receiptVerified = false; });

  it("shows saved on the device for SYNCED without a verified receipt", () => {
    const html = renderToStaticMarkup(<StatusBarLive evidence />);
    expect(html).not.toContain(SAVE_STATES.SYNCED.label);
    expect(html).toContain(SAVE_STATES.LOCAL_DURABLE.label);
  });

  it("shows saved on the server once the receipt was verified here", () => {
    read.receiptVerified = true;
    const html = renderToStaticMarkup(<StatusBarLive evidence />);
    expect(html).toContain(SAVE_STATES.SYNCED.label);
  });

  it("never shows saved on the server without the evidence saver", () => {
    read.receiptVerified = true;
    const html = renderToStaticMarkup(<StatusBarLive evidence={false} />);
    expect(html).not.toContain(SAVE_STATES.SYNCED.label);
  });
});

// ED-01c (NF2-P2): the product bar's chip is calm; only its own region speaks.
describe("StatusBarLive in the product editor", () => {
  it("renders the chip without a live region and keeps one empty region for level changes", () => {
    read.receiptVerified = true;
    const html = renderToStaticMarkup(<StatusBarLive evidence online />);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain('role="status"></span>');
    expect(html).toContain(SAVE_STATES.SYNCED.label);
  });

  it("offline, says how many changes wait next to Izvan mreže", () => {
    // Changes wait, so no receipt covers them yet.
    read.receiptVerified = false;
    const html = renderToStaticMarkup(<StatusBarLive evidence online={false} pending={3} />);
    expect(html).toContain("Izvan mreže, spremljeno na uređaju, čeka vezu: 3 izmjene");
    const none = renderToStaticMarkup(<StatusBarLive evidence online={false} pending={0} />);
    expect(none).not.toContain("čeka vezu");
  });

  it("shows queued changes while offline after losing a reply, then waits for confirmation online", () => {
    const original = { ...read };
    try {
      read.state = "ERROR";
      read.awaitingReply = true;
      read.receiptVerified = false;
      const offline = renderToStaticMarkup(<StatusBarLive evidence online={false} pending={2} />);
      expect(offline).toContain("Izvan mreže, spremljeno na uređaju, čeka vezu: 2 izmjene");
      expect(offline).not.toContain("Čekamo potvrdu poslužitelja");
      const online = renderToStaticMarkup(<StatusBarLive evidence online pending={2} />);
      expect(online).toContain("Spremljeno na uređaju. Čekamo potvrdu poslužitelja.");
      expect(online).not.toContain("Izvan mreže");
    } finally {
      Object.assign(read, original);
    }
  });

  it("offline, claims the device only once the saver confirmed the local save", () => {
    read.receiptVerified = false;
    const original = read.state;
    try {
      for (const state of ["EDITING", "SAVING_LOCAL"] as const) {
        read.state = state;
        const html = renderToStaticMarkup(<StatusBarLive evidence online={false} pending={2} />);
        expect(html).toContain(`Izvan mreže, ${lowerFirst(SAVE_STATES[state].label)}, čeka vezu: 2 izmjene`);
        expect(html).not.toContain(SAVE_STATES.LOCAL_DURABLE.label);
      }
      read.state = "LOCAL_DURABLE";
      expect(renderToStaticMarkup(<StatusBarLive evidence online={false} />)).toContain(`Izvan mreže, ${lowerFirst(SAVE_STATES.LOCAL_DURABLE.label)}`);
    } finally {
      read.state = original;
    }
  });

  it("keeps the older bar a live chip when no network state is given", () => {
    const html = renderToStaticMarkup(<StatusBarLive evidence />);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).not.toContain('role="status"></span>');
  });
});

// S1 (prototype): "Što se bilježi" right after the chip, "Poruka sebi" last, the range as "n / min do max riječi".
describe("StatusBarLive in the prototype's order", () => {
  it("puts the recorded button after the chip and the trailing note button last", () => {
    const html = renderToStaticMarkup(
      <StatusBarLive evidence online onRecorded={() => undefined} trailing={<button>Poruka sebi</button>}
        length={{ words: 1234, range: { min: 6000, max: 8000 } }}>
        <span>ništa za provjeru</span>
      </StatusBarLive>,
    );
    const at = (text: string) => html.indexOf(text);
    expect(at("Što se bilježi")).toBeGreaterThan(at(SAVE_STATES.LOCAL_DURABLE.label));
    expect(at("1234 / 6000 do 8000 riječi")).toBeGreaterThan(at("Što se bilježi"));
    expect(at("ništa za provjeru")).toBeGreaterThan(at("1234 / 6000 do 8000 riječi"));
    expect(at("Poruka sebi")).toBeGreaterThan(at("ništa za provjeru"));
  });

  it("has no recorded button unless the page can open its dialog", () => {
    expect(renderToStaticMarkup(<StatusBarLive evidence online />)).not.toContain("Što se bilježi");
  });
});
