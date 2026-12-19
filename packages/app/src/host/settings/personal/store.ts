import {
  PERSONAL_CACHE_KEY,
  personalSettingsPort,
  readPersonalCache,
  writePersonalCache,
  type PersonalSetting,
  type PersonalSettingsPort,
  type PersonalValue,
} from "@/client/personal-settings";

export type PersonalProblem = "signedOut" | "refused" | "failed";

/** What the hooks read: the values, where they came from, what is on its way and the last refusal per key. */
export type PersonalState = {
  readonly values: ReadonlyMap<string, PersonalSetting>;
  // cache: drawn from this browser's copy; server: the server answered; none: neither yet.
  readonly origin: "none" | "cache" | "server";
  readonly pending: ReadonlySet<string>;
  readonly problems: ReadonlyMap<string, PersonalProblem>;
};

/** What the server render and the first (hydrating) frame show: nothing of the person, so both agree. */
export const EMPTY_PERSONAL: PersonalState = { values: new Map(), origin: "none", pending: new Set(), problems: new Map() };

export type PersonalStore = {
  readonly snapshot: () => PersonalState;
  readonly subscribe: (listener: () => void) => () => void;
  /** Asks the server once (again on `force`); its answer replaces the copy. */
  readonly load: (force?: boolean) => Promise<void>;
  /** Sends one value (null goes back to the institution's or the default). Nothing changes on screen until the server answers. */
  readonly save: (key: string, value: PersonalValue | null) => Promise<"saved" | PersonalProblem>;
};

type StoreWindow = {
  readonly addEventListener: (type: "storage", listener: (event: StorageEvent) => void) => void;
  readonly removeEventListener: (type: "storage", listener: (event: StorageEvent) => void) => void;
};

/** The page's own storage events; null on the server. */
function browserEvents(): StoreWindow | null {
  if (typeof window === "undefined") return null;
  return {
    addEventListener: (type, listener) => window.addEventListener(type, listener),
    removeEventListener: (type, listener) => window.removeEventListener(type, listener),
  };
}

function mapOf(values: readonly PersonalSetting[]): Map<string, PersonalSetting> {
  return new Map(values.map((setting) => [setting.key, setting]));
}

function browserLocal(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * One store per page: every hook of every key shares the same server answer. The copy of this
 * browser is only the first frame; the server's answer replaces it. Another tab that saves writes
 * the copy, and the `storage` event brings its values here.
 */
export function createPersonalStore(
  port: PersonalSettingsPort = personalSettingsPort(),
  storage: Pick<Storage, "getItem" | "setItem"> | null = browserLocal(),
  win: StoreWindow | null = browserEvents(),
): PersonalStore {
  const cached = readPersonalCache(storage);
  let state: PersonalState = {
    values: mapOf(cached),
    origin: cached.length > 0 ? "cache" : "none",
    pending: new Set(),
    problems: new Map(),
  };
  const listeners = new Set<() => void>();
  let loading: Promise<void> | null = null;

  const set = (next: Partial<PersonalState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };

  const heard = (event: Event) => {
    const { key, newValue } = event as StorageEvent;
    if (key !== PERSONAL_CACHE_KEY && key !== null) return;
    // A cleared storage (sign-out in another tab) takes this tab's copy with it.
    if (newValue === null || newValue === undefined) return set({ values: new Map(), origin: "none" });
    const values = readPersonalCache({ getItem: () => newValue, setItem: () => undefined });
    set({ values: mapOf(values), origin: "server" });
  };

  return {
    snapshot: () => state,
    subscribe(listener) {
      if (listeners.size === 0) win?.addEventListener("storage", heard);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) win?.removeEventListener("storage", heard);
      };
    },
    load(force = false) {
      if (loading !== null && !force) return loading;
      loading = port.read().then((read) => {
        if (read.kind === "ready") {
          writePersonalCache(storage, read.values);
          set({ values: mapOf(read.values), origin: "server" });
        } else if (read.kind === "signedOut") {
          // Nobody signed in: nobody's values are shown.
          set({ values: new Map(), origin: "none" });
        }
        // unavailable: the copy stays (work without the network). Only a server answer is final:
        // the next hook that mounts asks again.
        if (read.kind !== "ready") loading = null;
      });
      return loading;
    },
    async save(key, value) {
      set({ pending: new Set(state.pending).add(key), problems: without(state.problems, key) });
      const saved = await port.save([{ key, value }]);
      const pending = new Set(state.pending);
      pending.delete(key);
      if (saved.kind === "saved") {
        writePersonalCache(storage, saved.values);
        set({ values: mapOf(saved.values), origin: "server", pending });
        return "saved";
      }
      // The old value stays on screen; the hook tells the person it was not saved.
      set({ pending, problems: new Map(state.problems).set(key, saved.kind) });
      return saved.kind;
    },
  };
}

function without<K, V>(map: ReadonlyMap<K, V>, key: K): ReadonlyMap<K, V> {
  if (!map.has(key)) return map;
  const next = new Map(map);
  next.delete(key);
  return next;
}

let shared: PersonalStore | null = null;

/** The page's one store, made on first use (never at import, so tests and the server render stay clean). */
export function personalStore(): PersonalStore {
  shared ??= createPersonalStore();
  return shared;
}
