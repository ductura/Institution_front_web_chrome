/**
 * ED-NEMOGUC-UNOS-WEB (owner decision 10. 12.): text from key events whose timing no hand can produce is not
 * called typed. Its range takes `unknown_input`, the neutral mark that input without a key already takes; nothing
 * else follows from it.
 *
 * - It only watches: every handler returns false and none calls `preventDefault`, so no key is slowed, changed or
 *   refused and no text is ever lost.
 * - Only character keys count (one code point, no Ctrl, Alt or Meta, not repeated, not composing). Any other key,
 *   an untrusted event and blur end the run.
 * - A step counts only when the previous character key was released before the next one went down, its hold and
 *   the time to the next key both within the bound. A key still held when the next goes down, a lost keyup or an
 *   auto-repeat counts as nothing: when in doubt the text stays typed.
 * - Only a long run of steps marks the text, from the key that completes it on, so a coarsened clock (a browser
 *   that rounds event times) cannot turn ordinary typing into one.
 * - It keeps the time of the last character key's press and release, the code of that key until its release and
 *   the length of the run. No text, no character, no log; nothing is stored, sent or shown.
 */

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/** The bound on a key's hold and on the time to the next key, in ms. */
export const PACE_BOUND_MS = 5;

/** How many steps within the bound in a row mark the text, from the key that completes them on. */
export const PACE_RUN = 8;

/** What one key event needs to be read: never its text beyond whether it types one code point. */
type Key = Pick<KeyboardEvent, "isTrusted" | "key" | "timeStamp">
  & Partial<Pick<KeyboardEvent, "code" | "repeat" | "isComposing" | "ctrlKey" | "altKey" | "metaKey">>;

/** A character key: one code point, no command modifier, not an auto-repeat, not a step of a composition. */
function isCharacterKey(event: Key): boolean {
  return event.isTrusted && event.repeat !== true && event.isComposing !== true
    && !event.ctrlKey && !event.altKey && !event.metaKey && [...event.key].length === 1;
}

export class KeyPaceWatch {
  /** The last character key: when it went down and came up (null while held), and its code until it comes up. */
  private last: { code: string; down: number; up: number | null } | null = null;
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
        keyup: (_view, event) => this.keyUp(event),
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
    if (!isCharacterKey(event)) return this.reset();
    const at = event.timeStamp;
    const last = this.last;
    const step = last !== null && last.up !== null
      && last.up >= last.down && last.up - last.down <= PACE_BOUND_MS
      && at >= last.up && at - last.down <= PACE_BOUND_MS;
    this.run = step ? this.run + 1 : 0;
    this.last = { code: event.code ?? "", down: at, up: null };
    if (this.run >= PACE_RUN) this.mark();
    return false;
  }

  private keyUp(event: Key): false {
    const last = this.last;
    if (event.isTrusted && last !== null && last.up === null && (event.code ?? "") === last.code) {
      this.last = { code: "", down: last.down, up: event.timeStamp };
    }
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
    return false;
  }
}
