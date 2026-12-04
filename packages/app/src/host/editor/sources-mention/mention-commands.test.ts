// @vitest-environment jsdom
// ED-CIJELI: "/predaje" opens "Povijest i usporedba" while a host offers it, and is absent (so disabled) otherwise.
import { afterEach, describe, expect, it } from "vitest";

import { offerWorkHistory, WORK_HISTORY_EVENT } from "../../../../../../src/components/editor/commands/work-history-event";
import { mentionCommands } from "./mention-commands";

const asked: number[] = [];
const listen = () => { asked.length = 0; const on = (e: Event) => { asked.push(1); e.preventDefault(); }; document.addEventListener(WORK_HISTORY_EVENT, on); return () => document.removeEventListener(WORK_HISTORY_EVENT, on); };
let stop: (() => void) | null = null;
afterEach(() => { stop?.(); stop = null; });

describe("mentionCommands predaje", () => {
  it("is not offered without a history host", () => {
    expect(mentionCommands({}).predaje).toBeUndefined();
  });
  it("asks the page for the history dialog when a host offers it", () => {
    const off = offerWorkHistory();
    const unlisten = listen();
    stop = () => { off(); unlisten(); };
    const run = mentionCommands({}).predaje;
    expect(run).toBeTypeOf("function");
    run!();
    expect(asked).toEqual([1]);
  });
  it("keeps the commands the toolbar offered and podrijetlo", () => {
    const fusnota = () => undefined;
    const origin = () => undefined;
    const commands = mentionCommands({ fusnota }, origin);
    expect(commands.fusnota).toBe(fusnota);
    expect(commands.podrijetlo).toBe(origin);
  });
});