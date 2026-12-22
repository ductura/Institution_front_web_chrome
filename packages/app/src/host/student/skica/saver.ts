// Saves one open skica: a short pause after typing, one save at a time, and never silently giving up. After a failed
// save the text stays unsaved in the editor and the next change (or `retry`) tries again.
import type { SaveFailure, SkicaStore } from "./store.ts";

export type SaveState = "saved" | "waiting" | SaveFailure;
type Content = { title: string; text: string };

export class SkicaSaver {
  private dirty = false;
  private pending: Content | null = null;
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private state: SaveState = "saved";

  constructor(
    private readonly store: Pick<SkicaStore, "save">,
    private readonly id: string,
    private rev: number,
    private readonly read: () => Content,
    private readonly now: () => number,
    private readonly onState: (state: SaveState) => void,
    private readonly pause = 400,
  ) {}

  /** Another tab changed or deleted the skica: this text can only go into a new one. */
  private get stopped(): boolean { return this.state === "conflict" || this.state === "gone"; }
  /** Nothing typed here is waiting, so a newer text of another tab may be shown. */
  get clean(): boolean { return !this.dirty && !this.running && !this.stopped; }
  /** The last save did not succeed: leaving now would lose text. */
  get failed(): boolean { return this.state !== "saved" && this.state !== "waiting"; }
  get revision(): number { return this.rev; }

  private set(state: SaveState): void {
    if (state === this.state) return;
    this.state = state;
    this.onState(state);
  }

  changed(): void {
    this.dirty = true;
    if (this.stopped) return;
    // A failure stays on screen until a save succeeds.
    if (!this.failed) this.set("waiting");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.pause);
  }

  /** Reads the text now (the editor may be gone a moment later) and saves it. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.dirty && !this.stopped) {
      this.pending = this.read();
      this.dirty = false;
      this.running ??= this.run();
    }
    return this.running ?? Promise.resolve();
  }

  /** The text of another tab is now shown here. */
  adopt(rev: number): void { this.rev = rev; }

  private async run(): Promise<void> {
    while (this.pending) {
      const content = this.pending;
      this.pending = null;
      const result = await this.store.save(this.id, content, this.rev, this.now());
      if (result.kind === "saved") {
        this.rev = result.rev;
        if (!this.pending) this.set(this.dirty ? "waiting" : "saved");
      } else {
        this.dirty = true;
        if (result.kind === "conflict" || result.kind === "gone") this.pending = null;
        this.set(result.kind);
      }
    }
    this.running = null;
  }
}
