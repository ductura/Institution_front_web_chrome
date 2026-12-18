/**
 * ED-NEMOGUC-UNOS-WEB (D-331): text from key events whose timing no hand can produce is not called typed. Its range
 * takes `unknown_input`, the neutral mark that input without a key already takes; nothing else follows from it.
 *
 * - It only watches: every handler returns false and none calls `preventDefault`, so no key is slowed, changed or
 *   refused and no text is ever lost.
 * - Only character keys count (one code point, no Ctrl, Alt or Meta, not composing; a repeat only when it is not
 *   the key already down). Any other key, an untrusted event and blur end the run.
 * - A step is the time from one character key going down to the next, within the bound. Only a long run of steps
 *   marks the text, from the key that completes it on, so a coarsened clock (a browser that rounds event times)
 *   cannot turn ordinary typing into one.
 * - It keeps the time and code of the last character key and the length of the run, in memory only. No text, no
 *   character, no log; nothing is stored, sent or shown.
 */

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/** The bound on the time from one character key going down to the next, in ms. */
export const PACE_BOUND_MS = 5;

/** How many steps within the bound in a row mark the text, from the key that completes them on. */
export const PACE_RUN = 8;

/** What one key event needs to be read: never its text beyond whether it types one code point. */
type Key = Pick<KeyboardEvent, "isTrusted" | "key" | "timeStamp">
  & Partial<Pick<KeyboardEvent, "code" | "repeat" | "isComposing" | "ctrlKey" | "altKey" | "metaKey">>;

/** A key that types one code point: no command modifier, not a step of a composition. */
function isCharacterKey(event: Key): boolean {
  return event.isTrusted && event.isComposing !== true
    && !event.ctrlKey && !event.altKey && !event.metaKey && [...event.key].length === 1;
}

export class KeyPaceWatch {
  /** The last character key: its code and when it went down. */
  private last: { code: string; down: number } | null = null;
  /** Steps within the bound in a row. */
  private run = 0;
  /** The key of the current task completed a run. */
  private markedInTask = false;
  private clearing = false;

  readonly plugin: Plugin = new Plugin({
    key: new PluginKey("originKeyPaceWatch"),
    props: {
      handleKeyDown: (_view, event) => this.keyDown(event),
      handleDOMEvents: {
        blur: () => this.reset(),
      },
    },
  });

  /** After the source observer (100 000) and the composition watch (99 999), before every keymap. */
  readonly extension = Extension.create({
    name: "originKeyPaceWatch",
    priority: 99_998,
    addProseMirrorPlugins: () => [this.plugin],
  });

  /** The key of the current task completed a run: its text is not typed. */
  get impossible(): boolean {
    return this.markedInTask;
  }

  private keyDown(event: Key): false {
    // A mark belongs to the key that completed the run; any later key starts unmarked.
    this.markedInTask = false;
    const last = this.last;
    const code = event.code ?? "";
    if (!isCharacterKey(event) || (event.repeat === true && (last === null || code === last.code))) return this.reset();
    const at = event.timeStamp;
    const step = last !== null && at >= last.down && at - last.down <= PACE_BOUND_MS;
    this.run = step ? this.run + 1 : 0;
    this.last = { code, down: at };
    if (this.run >= PACE_RUN) this.mark();
    return false;
  }

  /** Holds until the end of the task of the key, like the source observer: the change of that key comes in it. */
  private mark(): void {
    this.markedInTask = true;
    if (this.clearing) return;
    this.clearing = true;
    setTimeout(() => {
      this.markedInTask = false;
      this.clearing = false;
    }, 0);
  }

  private reset(): false {
    this.last = null;
    this.run = 0;
    this.markedInTask = false;
    return false;
  }
}
