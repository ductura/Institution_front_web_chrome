import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms";
import { editorHelpHr } from "../../../lib/i18n/messages.hr";
import { defaultHelp, forLevel, levelOf, readHelp, readWorkHelp, settingsKey, toggleWarning, workHelpKey, workSettings, writeWorkHelp, warningKeys } from "./preferences";

describe("writing help preferences", () => {
  it("keeps the Croatian help copy clear of forbidden UI terms", () => {
    expect(findForbiddenTerms(JSON.stringify(editorHelpHr), "hr")).toEqual([]);
  });

  it("applies the prototype presets and recognises them after manual changes", () => {
    expect(forLevel("calm", [])).toEqual(["cmt"]);
    expect(forLevel("all", [])).toEqual(warningKeys);
    const custom = toggleWarning(defaultHelp.enabled, "claim");
    expect(levelOf(custom)).toBe("custom");
    expect(levelOf(toggleWarning(custom, "claim"))).toBe("basic");
    expect(forLevel("custom", custom)).toBe(custom);
  });

  it("restores an explicit custom level, including one matching a preset", () => {
    const stored = { ...defaultHelp, level: "custom" };
    expect(readHelp(() => JSON.stringify(stored))).toEqual(stored);
    expect(readHelp(() => '{"enabled":["cmt","cmt"]}')).toEqual({ enabled: ["cmt"], level: "calm" });
  });

  it("ED-125: says the level in the Upute group and offers the settings dialog", () => {
    const line = (level: keyof typeof editorHelpHr.levels) => editorHelpHr.panelLine.replace("{level}", editorHelpHr.levels[level]);
    expect(line("basic")).toBe("Što se podcrtava u tekstu: Osnovno");
    expect(line("custom")).toBe("Što se podcrtava u tekstu: Vlastito");
    expect(editorHelpHr.panelChange).toBe("Promijeni pomoć u tekstu");
    const help = readFileSync(join(__dirname, "EditorHelp.tsx"), "utf8");
    expect(help).toContain('t.panelLine.replace("{level}", t.levels[level])');
    // ED-CIJELI B42: the row moved to the Upute group; its button asks the page for the dialog.
    const upute = readFileSync(join(__dirname, "..", "..", "..", "..", "packages", "app", "src", "host", "editor", "right", "UputeGroup.tsx"), "utf8");
    expect(upute).toContain("helpLevelLine(help.level)");
    expect(upute).toContain('requestHelpView("writing")');
  });

  it("uses the basic preset with corrupt or blocked storage", () => {
    for (const read of [() => null, () => "{", () => '{"enabled":["unknown"]}', () => { throw new Error(); }]) {
      expect(readHelp(read)).toEqual(defaultHelp);
    }
    expect(readHelp(() => '{"enabled":[]}')).toEqual({ enabled: [], level: "custom" });
  });
});

describe("IDE-R17 writing hints per owner and work", () => {
  const key = workHelpKey("ana", "essay")!;
  it("uses an unambiguous pair and never creates an anonymous work key", () => {
    expect(workHelpKey("a:b", "c")).not.toBe(workHelpKey("a", "b:c"));
    expect(workHelpKey("", "essay")).toBeNull();
    expect(workHelpKey("ana", " ")).toBeNull();
  });

  it("inherits the existing settings until an override, stores only advice and keeps global controls live", () => {
    const data = new Map([[settingsKey, JSON.stringify(defaultHelp)]]);
    const read = (name: string) => data.get(name) ?? null;
    expect(readWorkHelp(read, key)).toEqual(defaultHelp);
    const local = workSettings(defaultHelp, ["long"]);
    writeWorkHelp((name, value) => data.set(name, value), key, local);
    expect(JSON.parse(data.get(key)!)).toEqual({ enabled: ["long"], level: "custom" });
    expect(readWorkHelp(read, key)).toEqual(local);
    for (const other of [workHelpKey("ana", "review"), workHelpKey("ivan", "essay"), null]) {
      expect(readWorkHelp(read, other)).toEqual(defaultHelp);
    }
    data.set(settingsKey, JSON.stringify({ enabled: ["cmt"] }));
    expect(readWorkHelp(read, key).enabled).toEqual(["long", "cmt"]);
    data.delete(key);
    expect(readWorkHelp(read, key).level).toBe("calm");
  });

  it("keeps global defaults on invalid work data or unavailable storage and supports an empty selection", () => {
    for (const value of ["{", '{"enabled":["cmt"]}', '{"enabled":["paste"]}', '{"enabled":["other"]}']) {
      expect(readWorkHelp(name => name === key ? value : '{"enabled":["cmt"]}', key).level).toBe("calm");
    }
    expect(readWorkHelp(() => { throw new Error(); }, key)).toEqual(defaultHelp);
    expect(readWorkHelp(name => name === key ? '{"enabled":[]}' : null, key).enabled).toEqual(["paste", "cmt"]);
    expect(() => writeWorkHelp(() => { throw new Error(); }, key, defaultHelp)).not.toThrow();
    expect(workSettings(defaultHelp, defaultHelp.enabled, true).level).toBe("custom");
  });
});
