import { describe, expect, it } from "vitest";

import { readAttachmentUsage } from "../../../../../../src/client/work-attachments";
import { countText, judge, roomText, sizeText, type Smallest } from "./image-space";
import { imageHostHr } from "./messages.hr";

const MB = 1024 * 1024;
const usage = (usedBytes: number, count = 3) => ({ usedBytes: Math.round(usedBytes), count, maxBytes: 100 * MB, maxCount: 200 });
const ready = (bytes: number, type = "image/jpeg") => ({ bytes: { length: Math.floor(bytes) } as Uint8Array, type, sha256: "a" });
const smaller = (bytes: number, width: number): Smallest => ({ picture: { bytes: ready(bytes).bytes, type: "image/jpeg", width }, ready: ready(bytes) });
const say = (used: number, adds: number, extra: Partial<Parameters<typeof judge>[0]> = {}, count = 3) =>
  judge({ usage: usage(used, count), ready: ready(adds), pickedBytes: Math.floor(adds), width: 1600, held: false, smallest: null, ...extra });

describe("room for pictures (SL-1)", () => {
  it("writes the taken room without ever claiming more free room than there is", () => {
    expect(roomText(usage(11.4 * MB))).toBe("12 od 100 MB");
    expect(roomText(usage(99.71 * MB))).toBe("99,8 od 100 MB");
    expect(roomText(usage(100 * MB - 1))).toBe("100 od 100 MB");
    expect(roomText(usage(0))).toBe("0 od 100 MB");
    expect(sizeText(1)).toBe("0,1");
    expect(countText(usage(0, 31))).toBe("31 od 200 slika");
  });

  it("says the original's size only when the picture was really reduced", () => {
    expect(say(11 * MB, 0.3 * MB, { pickedBytes: 4.1 * MB }).text).toBe("Ova slika dodaje 0,3 MB. Izvorna fotografija ima 4,1 MB, pa smo je smanjili.");
    expect(say(11 * MB, 0.3 * MB, { pickedBytes: 0.3 * MB + 200 }).text).toBe("Ova slika dodaje 0,3 MB.");
  });

  it("near the limit says how many more such pictures fit, by bytes and by count", () => {
    const near = say(94 * MB, 0.3 * MB);
    expect([near.state, near.text]).toEqual(["near", "Ova slika dodaje 0,3 MB. Ostaje mjesta za još otprilike 19 ovakvih slika."]);
    expect(say(10 * MB, 0.3 * MB, {}, 196).text).toContain("3 ovakve slike.");
    expect(say(10 * MB, 0.3 * MB, {}, 198).text).toContain("1 ovakvu sliku.");
    expect(say(10 * MB, 0.3 * MB, {}, 199).text).toContain("Nakon nje neće biti mjesta");
    expect(imageHostHr.space.left(11)).toContain("11 ovakvih slika");
    expect(imageHostHr.space.left(22)).toContain("22 ovakve slike");
  });

  it("when full offers the smaller version and promises a sharp print only if its width allows", () => {
    const used = 100 * MB - 0.2 * MB;
    const offer = say(used, 0.3 * MB, { smallest: smaller(0.1 * MB, 1240) });
    expect([offer.state, offer.smaller, offer.text]).toEqual(["full", true,
      "Za ovu sliku nedostaje 0,1 MB. Može ući u manjoj veličini, 0,1 MB, i na ispisu ostaje jasna."]);
    expect(say(used, 0.3 * MB, { smallest: smaller(0.1 * MB, 640) }).text).toContain("na ispisu neće biti sasvim jasna");
    const none = say(used, 0.3 * MB);
    expect([none.send, none.smaller]).toEqual([null, false]);
    expect(none.text).toContain("Ne stane ni u manjoj veličini");
  });

  it("refuses the 201st picture, but not one the work already has", () => {
    expect(say(MB, MB, {}, 200).send).toBeNull();
    expect(say(MB, MB, {}, 200).text).toContain("Rad već ima 200 slika");
    const again = say(100 * MB, MB, { held: true }, 200);
    expect([again.send !== null, again.text]).toEqual([true, imageHostHr.space.held]);
  });
});

describe("usage from the server (SL-1)", () => {
  const answering = (answer: unknown) => readAttachmentUsage((async () => answer) as never, "w");
  const body = { usedBytes: 5, count: 1, maxBytes: 100, maxCount: 200 };

  it("takes whole numbers only and is silent about everything else", async () => {
    await expect(answering({ ok: true, status: 200, body })).resolves.toEqual(body);
    await expect(answering({ ok: false, status: 0, code: "client_rejected" })).resolves.toBeNull();
    await expect(answering({ ok: true, status: 200, body: { ...body, count: 1.5 } })).resolves.toBeNull();
    await expect(answering({ ok: true, status: 200, body: { ...body, maxBytes: 0 } })).resolves.toBeNull();
    await expect(readAttachmentUsage((async () => { throw new Error("offline"); }) as never, "w")).resolves.toBeNull();
  });
});
