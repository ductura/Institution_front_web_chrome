/**
 * WEB-PODRIJETLO-UNOSA (DAN-1624): the origin of a completed IME composition.
 *
 * An IME (a Japanese, Chinese or Korean keyboard, a mobile keyboard, a dead key)
 * builds a word in several steps, each in a browser task of its own: only the
 * first step comes with the compositionstart and only the last with the
 * compositionend. The source observer (`SourceObserver`) forgets what it saw at
 * the end of every task, so it can tell only the step that shares a task with
 * one of those events, and every other step of the word, the committed text
 * included, was marked `unknown_input`. The owner decided (9. 12.) that the
 * text of a trusted composition is typing; this watch keeps the composition
 * open across its tasks so the completed word is.
 *
 * - It only watches: every handler returns false and none calls
 *   `preventDefault`, so no input method is slowed, changed or refused and no
 *   text is ever lost.
 * - It keeps two booleans and nothing else: no text, no key, no time, no count.
 * - Only trusted events open it. A step counts only when a trusted
 *   `insertCompositionText` came in its own task while the composition was
 *   open; the change must still be `keyless-input` (the observer checked that
 *   it inserts exactly that text), so a program's insert during a composition
 *   stays `unknown_input`.
 * - It closes at the end of the task of the trusted compositionend, on a
 *   trusted keydown outside a composition (`isComposing` false, UI Events) and
 *   on blur, so a composition that never ended cannot make later input typed.
 * - Input without a key outside a composition (dictation that inserts text
 *   directly, an on-screen keyboard or a voice tool that sends no key) is left
 *   as it is: the editor cannot confirm where it came from, so it stays
 *   `unknown_input`, a neutral mark that judges nothing.
 */

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

import type { SourceObservation } from "@/editor";

/** What one composition event or key needs to be read: never its data. */
type Seen = Pick<Event, "isTrusted"> & Partial<Pick<InputEvent, "inputType">> & Partial<Pick<KeyboardEvent, "isComposing">>;

export class CompositionWatch {
  /** A trusted compositionstart came and its composition has not ended. */
  private open = false;
  /** A trusted `insertCompositionText` came in the current task while the composition was open. */
  private stepInTask = false;
  private clearingStep = false;
  private closing = false;

  readonly plugin: Plugin = new Plugin({
    key: new PluginKey("originCompositionWatch"),
    props: {
      handleKeyDown: (_view, event) => this.key(event),
      handleDOMEvents: {
        compositionstart: (_view, event) => this.start(event),
        compositionend: (_view, event) => this.end(event),
        beforeinput: (_view, event) => this.input(event),
        blur: () => this.close(),
      },
    },
  });

  /** Right after the source observer (100 000), before every keymap, which could stop a keydown from reaching it. */
  readonly extension = Extension.create({
    name: "originCompositionWatch",
    priority: 99_999,
    addProseMirrorPlugins: () => [this.plugin],
  });

  /** A step of a trusted composition came in this task. */
  get composing(): boolean {
    return this.stepInTask;
  }

  /**
   * Whether the change the observer saw as `seen` inserts the text of a trusted
   * composition: the observer's own answer (a composition event of the same
   * task) or a step of a composition this watch kept open.
   */
  composed(seen: SourceObservation): boolean {
    return seen.composing || this.stepInTask;
  }

  private start(event: Seen): false {
    if (event.isTrusted) {
      this.open = true;
      this.closing = false;
    }
    return false;
  }

  private input(event: Seen): false {
    if (!event.isTrusted || event.inputType !== "insertCompositionText" || !this.open) return false;
    this.stepInTask = true;
    if (!this.clearingStep) {
      this.clearingStep = true;
      setTimeout(() => {
        this.stepInTask = false;
        this.clearingStep = false;
      }, 0);
    }
    return false;
  }

  /** The text of the last step is applied in the task of the compositionend, before or after it: close at its end. */
  private end(event: Seen): false {
    if (!event.isTrusted || !this.open || this.closing) return false;
    this.closing = true;
    setTimeout(() => {
      if (this.closing) this.close();
    }, 0);
    return false;
  }

  private key(event: Seen): false {
    if (event.isTrusted && event.isComposing === false) this.close();
    return false;
  }

  private close(): false {
    this.open = false;
    this.stepInTask = false;
    this.closing = false;
    return false;
  }
}
