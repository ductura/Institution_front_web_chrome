// @vitest-environment node
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { it, expect, afterEach } from "vitest";
import { protectJournal } from "./sealed-rows";
import { beforeJournalLocks, forgetJournalKey, journalEpoch, receiveJournalKey } from "./session-key";

const scope = "b".repeat(64);
const options = { indexedDB, IDBKeyRange };
const name = "ductus-journal-v1-" + scope;
const open = (lock=true) => {
  const db = new Dexie(name, options);
  db.version(7).stores({snapshots:"documentId", pending:"[documentId+localSeq],documentId"});
  if (lock) protectJournal(db,scope);
  return db;
};
async function login(secret="ab") {
  await receiveJournalKey(new Response(JSON.stringify({journalScope:scope,sessionTag:"test"}),{
    headers:{"ductus-journal-key":secret.repeat(32)}
  }),journalEpoch());
}
afterEach(async()=>{
  forgetJournalKey();
  await new Dexie(name,options).delete();
});
const row = {documentId:"first",document:{text:"test marker"},bytes:new Uint8Array([0,2,255])};
it("seals snapshots and compound rows, denies a wrong key and reopens for the owner", async()=>{
  await login();
  const db=open();
  await db.transaction("rw",db.tables,async()=>{
    await db.table("snapshots").put(row);
    await db.table("pending").put({...row,localSeq:1});
    expect(await db.table("snapshots").get("first")).toEqual(row);
  });
  const raw=db.backendDB().transaction("snapshots").objectStore("snapshots").get("first");
  const stored=await new Promise(resolve=>{raw.onsuccess=()=>resolve(raw.result)});
  expect(stored).toHaveProperty("sealed");
  expect(stored).not.toHaveProperty("document");
  forgetJournalKey();
  await expect(db.table("pending").toArray()).rejects.toThrow();
  await login("cd");
  await expect(db.table("snapshots").get("first")).rejects.toThrow();
  await login();
  expect(await db.table("pending").where("documentId").equals("first").toArray()).toEqual([{...row,localSeq:1}]);
  db.close();
});
it("during the last write answers its own database and no other on the same scope", async()=>{
  await login();
  const own=open(), second=open();
  await own.table("snapshots").put(row);
  await second.table("snapshots").get("first");
  let end!: () => void;
  const off=beforeJournalLocks(scope,own,()=>new Promise<void>(resolve=>{end=resolve;}));
  forgetJournalKey();
  await expect(second.table("snapshots").get("first")).rejects.toThrow();
  await expect(second.table("pending").put({...row,localSeq:2})).rejects.toThrow();
  await own.table("pending").put({...row,localSeq:1});
  expect(await own.table("pending").toArray()).toEqual([{...row,localSeq:1}]);
  end();
  await new Promise(resolve=>setTimeout(resolve,0));
  await expect(own.table("snapshots").get("first")).rejects.toThrow();
  off();
  own.close();
  second.close();
});
it("migrates existing rows atomically and preserves them if locked",async()=>{
  const old=open(false);
  await old.table("snapshots").put(row);
  old.close();
  await expect(open().open()).rejects.toThrow();
  await login();
  const db=open();
  expect(await db.table("snapshots").get("first")).toEqual(row);
  db.close();
});
it("keeps parallel reads and the subsequent write in the same live transaction", async()=>{
  await login();
  const db=open();
  await db.table("snapshots").put(row);
  await db.table("pending").put({...row,localSeq:1});
  await db.transaction("rw",db.tables,async()=>{
    const [snapshot, pending, missing] = await Promise.all([
      db.table("snapshots").get("first"),
      db.table("pending").where("documentId").equals("first").toArray(),
      db.table("snapshots").get("absent"),
    ]);
    expect(snapshot).toEqual(row);
    expect(pending).toEqual([{...row,localSeq:1}]);
    expect(missing).toBeUndefined();
    await db.table("snapshots").put({...row,documentId:"second"});
  });
  expect(await db.table("snapshots").count()).toBe(2);
  db.close();
});

it("reopens nested byte arrays intact across chunk and base64 boundaries in a large snapshot", async () => {
  await login();
  const segments = [0, 1, 2, 8191, 8192, 8193, 524289].map(length => {
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) bytes[i] = (i * 37 + 130) & 255;
    return { bytes };
  });
  const first = open();
  await first.table("snapshots").put({ documentId: "large", segments });
  first.close();
  const second = open();
  try {
    const restored = await second.table("snapshots").get("large");
    expect(restored.segments).toHaveLength(segments.length);
    for (const [i, expected] of segments.entries()) {
      const actual = restored.segments[i].bytes;
      expect(actual).toBeInstanceOf(Uint8Array);
      expect(actual.length).toBe(expected.bytes.length);
      expect(expected.bytes.every((byte, j) => actual[j] === byte)).toBe(true);
    }
  } finally {
    second.close();
  }
});
