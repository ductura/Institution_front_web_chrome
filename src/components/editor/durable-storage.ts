/**
 * ED-POB-09: the browser may clear a site's storage when the device runs out of room, and with it the text the server
 * has not confirmed yet. Asks the browser to keep it for good. Chrome and Safari decide by themselves, Firefox asks the
 * person; so it is asked only once there is own text to keep, and at most once a week. A refusal changes nothing: the
 * text is still written to the device and sent as before.
 */
const ASKED_KEY = "ductura.editor.storage-asked.v1";
const AGAIN_MS = 7 * 24 * 60 * 60 * 1000;

type Durable = Partial<Pick<StorageManager, "persist" | "persisted">>;

const browserStorage = (): Durable | null => (typeof navigator === "undefined" ? null : navigator.storage ?? null);

/** True when the browser keeps the storage, false when it does not or cannot say. Never throws. */
export async function keepStorage(storage?: Durable | null, now: number = Date.now()): Promise<boolean> {
  try {
    if (storage === undefined) storage = browserStorage();
    if (!storage?.persist || !storage.persisted) return false;
    if (await storage.persisted()) return true;
    const asked = Number(localStorage.getItem(ASKED_KEY));
    // A clock set back does not silence the question for good.
    if (asked > 0 && asked <= now && now - asked < AGAIN_MS) return false;
    // Written first: where the mark cannot be kept the person would be asked at every visit.
    localStorage.setItem(ASKED_KEY, String(now));
    return await storage.persist();
  } catch {
    return false;
  }
}
