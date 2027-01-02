/** Kept in step with `EXIT_COPY_KEY_PREFIX` of src/client/device-forget.ts, which keeps these at sign-out. */
export const EXIT_COPY_PREFIX = "ductura:editor-exit:";
/** SIG-ODJAVA-WEB: a copy kept at sign-out lasts seven days on this device, then goes at the next read. */
export const EXIT_COPY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type ExitCopy = {
  readonly assignmentId: string;
  readonly at: number;
  readonly text: string | null;
};

const scopePrefix = (scope: string) => `${EXIT_COPY_PREFIX}${scope}:`;

export function copyStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function keepExitCopy(storage: Storage | null, scope: string, copy: ExitCopy): boolean {
  if (!storage) return false;
  try {
    const id = copy.text === null ? "journal" : crypto.randomUUID();
    const key = `${scopePrefix(scope)}${encodeURIComponent(copy.assignmentId)}:${id}`;
    const value = JSON.stringify(copy);
    try {
      storage.setItem(key, value);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "QuotaExceededError")) return false;
      // Waiting until the next sign-in to reclaim expired space could lose the last edit.
      dropExpiredExitCopies(storage);
      storage.setItem(key, value);
    }
    return true;
  } catch {
    return false;
  }
}

function exitKeys(storage: Storage, prefix: string): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

function parseCopy(raw: string | null): ExitCopy | null {
  try {
    const copy: Partial<ExitCopy> | null = JSON.parse(raw ?? "null");
    if (!copy || typeof copy.assignmentId !== "string" || !copy.assignmentId ||
        typeof copy.at !== "number" || !(copy.at > 0 && copy.at <= 8.64e15) ||
        (copy.text !== null && typeof copy.text !== "string")) return null;
    const { assignmentId, at, text } = copy;
    return { assignmentId, at, text };
  } catch {
    return null;
  }
}

/** Past its seven days. A copy dated ahead of this device's clock is kept: it is never lost early. */
const expired = (copy: ExitCopy, now: number) => now - copy.at > EXIT_COPY_TTL_MS;

/**
 * Removes the copies of any scope on this device that are past their seven days; the number of
 * copies left (any scope), so a device with none needs no further look. Damaged entries are left.
 */
export function dropExpiredExitCopies(storage: Storage, now: number = Date.now()): number {
  try {
    let left = 0;
    for (const key of exitKeys(storage, EXIT_COPY_PREFIX)) {
      const copy = parseCopy(storage.getItem(key));
      if (copy && expired(copy, now)) storage.removeItem(key);
      else left += 1;
    }
    return left;
  } catch {
    return 0;
  }
}

/** Whether this device keeps a copy, within its seven days, for the journal scope `scope` only. */
export function hasExitCopies(storage: Storage, scope: string, now: number = Date.now()): boolean {
  return readExitCopies(storage, scope, now).length > 0;
}

/** The valid copies of `scope`, newest first; those past their seven days are removed as they are read. */
export function readExitCopies(storage: Storage, scope: string, now: number = Date.now()) {
  let keys: string[];
  try {
    keys = exitKeys(storage, scopePrefix(scope));
  } catch {
    return [];
  }
  return keys.flatMap((key) => {
    try {
      const copy = parseCopy(storage.getItem(key));
      if (!copy) return [];
      if (expired(copy, now)) {
        storage.removeItem(key);
        return [];
      }
      return [{ key, copy }];
    } catch {
      return [];
    }
  }).sort((a, b) => b.copy.at - a.copy.at);
}
