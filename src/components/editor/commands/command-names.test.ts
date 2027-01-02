// NAR-4: the same command carries the same name on the bar, the right-click menu, the selection bubble, the shortcut
// list and the list of all tools.
import { describe, expect, it } from "vitest";

import { selectionToFootnoteHr } from "../../../../packages/app/src/host/editor/footnote/selection-to-footnote";
import { oglViewsHr } from "../../../../packages/app/src/host/editor/ogl-naredbe-b/messages.hr";
import { pasteWhatHr } from "../../../../packages/app/src/host/editor/paste-what/messages.hr";
import { selectionBubbleHr } from "../../../../packages/app/src/host/editor/selection-bubble/messages.hr";
import { toolbarBehaviourHr } from "../../../../packages/app/src/host/editor/toolbar/messages.hr";
import { hr } from "../../../lib/i18n/messages.hr";
import { sampleTitle } from "./command-glyphs";
import { TOOL_NAMES } from "./tool-names";
import { commandNamesHr as names } from "./command-names.hr";
import { MARK_COMMANDS } from "./registry";
import { SHORTCUTS } from "./shortcut-definitions";
import { textMenuEntries } from "../../../../packages/app/src/host/editor/toolbar/context-menu-model";

describe("one name per command", () => {
  const bar = toolbarBehaviourHr;

  it("names the comment, the check mark and the stash the same everywhere", () => {
    expect([bar.menuCommentSelected, bar.menuSendComment, bar.barComment, sampleTitle("comment", "")]).toEqual(Array(4).fill(names.comment));
    expect([bar.quickHole, bar.barHole, sampleTitle("hole", "")]).toEqual(Array(3).fill(names.hole));
    expect([bar.menuStash, bar.editStash, pasteWhatHr.stash, selectionBubbleHr.actions.stash]).toEqual(Array(4).fill(names.stash));
    expect([selectionBubbleHr.actions.comment, oglViewsHr.hole]).toEqual([names.comment, names.hole]);
  });

  it("still finds a command by the name it had before", () => {
    expect(TOOL_NAMES.hole).toContain("mjesto za dopunu");
    expect(TOOL_NAMES.comment).toContain("komentiraj");
    expect(TOOL_NAMES.toFootnote).toContain("odabir u fusnotu");
  });

  it("names the two moves of the selected text the same everywhere", () => {
    expect([bar.menuToQuote, hr.toolbar.convertItems.toQuote]).toEqual(Array(2).fill(names.toQuote));
    expect([bar.menuToFootnote, hr.toolbar.convertItems.toFootnote, selectionToFootnoteHr.label, sampleTitle("toFootnote", "")])
      .toEqual(Array(4).fill(names.toFootnote));
  });

  it("gives a mark one name and one key, on Mac keyboards too", () => {
    for (const id of ["bold", "italic"] as const) {
      const { name, keys } = MARK_COMMANDS[id];
      expect([hr.toolbar[id], selectionBubbleHr.actions[id], sampleTitle(id, "")]).toEqual(Array(3).fill(name));
      for (const mac of [false, true]) {
        const row = textMenuEntries({ role: "student", editable: true, hasSelection: true, canComment: true, mac })?.find((e) => "id" in e && e.id === id);
        expect(row, id).toMatchObject({ label: name, hint: keys(mac) });
      }
      expect(SHORTCUTS.find((d) => d.id === id), id).toMatchObject({ label: name, keys: keys(false).replace("Ctrl", "Mod") });
    }
  });
});
