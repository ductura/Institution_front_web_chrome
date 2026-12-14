import { createApi } from "@/client/api";
import { pagePerson } from "@/client/page-person";

type RecordBody = { revision: number; state: string; scope: string };
export type SaveStatus = "ready" | "saving" | "saved" | "offline" | "conflict" | "retry" | "limit" | "expired";
type Editions = Record<string, object>;

function decode(raw: string): Editions | null {
  try {
    const value = JSON.parse(raw, (key, item) => {
      if (key === "__proto__" || key === "constructor" || key === "prototype") throw Error();
      return item;
    });
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    if (Object.entries(value).some(([key, item]) =>
      !/^(?:live|V[1-9]\d*)$/.test(key) || !item || typeof item !== "object" || Array.isArray(item))) return null;
    return value;
  } catch { return null; }
}

/** One mounted work. The frame receives its edition only, never scope or another edition. */
export function studioSync(documentId: string, version: number | undefined, notify: (status: SaveStatus) => void,
  api = createApi()) {
  const params = { documentId };
  const edition = version && version > 0 ? "V" + version : "live";
  const person = pagePerson();
  let head: RecordBody | null = null;
  let editions: Editions = {};
  let status: SaveStatus = "offline";
  let loading: Promise<void> | undefined;
  let pending: object | undefined;
  let busy = false;
  function show(next: SaveStatus) {
    status = next;
    notify(next);
  }
  async function load() {
    if (person && pagePerson() !== person) return show("expired");
    // A disconnected institution must not leave the whole reading dialog blank.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 8000); });
    const read = await Promise.race([
      api("teacher.studio.get", { params, query: undefined, body: undefined }).catch(() => null), timeout,
    ]);
    clearTimeout(timer);
    if (!read?.ok) return show(read?.status === 401 ? "expired" : pending ? "retry" : "offline");
    if (person && (read.body.scope !== person || person !== pagePerson())) return show("expired");
    const data = decode(read.body.state);
    if (!data) return show("conflict");
    // A snapshot drafted without the first read has no common base with existing notes.
    // Even disjoint keys may refer to a single tool. Keep both copies until the teacher reviews them.
    const existing = data[edition];
    if (pending && existing && Object.keys(existing).length && JSON.stringify(existing) !== JSON.stringify(pending)) {
      return show("conflict");
    }
    head = read.body;
    editions = data;
    if (pending) return write();
    show("ready");
  }
  async function write(): Promise<void> {
    if (!head || busy || !pending || status === "conflict" || status === "expired") return;
    if (person && pagePerson() !== person) return show("expired");
    const proposed = { ...editions, [edition]: pending };
    const state = JSON.stringify(proposed);
    if (new TextEncoder().encode(state).length > 256 * 1024) return show("limit");
    if (state === head.state) { pending = undefined; return show("saved"); }
    pending = undefined;
    busy = true;
    show("saving");
    const body = { ...head, state };
    const result = await api("teacher.studio.put", { params, query: undefined, body }).catch(() => null);
    busy = false;
    if (!result?.ok || result.body.scope !== body.scope || result.body.revision !== body.revision + 1 || result.body.state !== state) {
      pending ??= proposed[edition];
      if (result?.status === 409) return show("conflict");
      if (result?.ok || result?.status === 401 || result?.status === 404) return show("expired");
      return show("retry");
    }
    head = result.body;
    editions = proposed;
    if (pending) return write();
    show("saved");
  }
  function recover() {
    if (loading) return loading;
    if (head || status === "conflict" || status === "expired") return;
    loading = load().finally(() => { loading = undefined; });
    return loading;
  }
  return {
    async open() {
      await recover();
      if (person && pagePerson() !== person && status !== "expired") show("expired");
      return { status, notes: status === "expired" ? {} : pending ?? editions[edition] ?? {} };
    },
    save(raw: string) {
      if (status === "expired" || status === "conflict") return;
      const data = decode('{"' + edition + '":' + raw + '}');
      if (!data || Object.keys(data).length !== 1) return show("limit");
      pending = data[edition];
      if (!head) return show("retry");
      return write();
    },
    // Without a local draft, hydration belongs to open() so the frame receives the notes
    // before it is allowed to replace a recovered edition with its empty initial state.
    async retry() {
      if (!pending) return;
      if (!head) await recover();
      else await write();
    },
    dirty: () => busy || !!pending,
  };
}
