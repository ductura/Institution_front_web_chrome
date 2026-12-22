// Test-only. Construct deterministic Studio examples in memory; no user files or ZIP snapshots.
import { crc32, deflateSync } from "node:zlib";
import codec from "../src/host/editor/import/studio-codec.js";

export function testPng(width: number, metadata: boolean, height = 1, color = 0) {
  const uint = (value: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(value); return b; };
  const chunk = (name: string, value: Buffer) => {
    const data = Buffer.concat([Buffer.from(name), value]);
    return Buffer.concat([uint(value.length), data, uint(crc32(data))]);
  };
  const stride = 1 + width * 3;
  const pixels = Buffer.alloc(stride * height, color);
  for (let row = 0; row < height; row++) pixels[row * stride] = 0;
  return Uint8Array.from(Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", Buffer.concat([uint(width), uint(height), Buffer.from([8,2,0,0,0])])),
    ...(metadata ? [chunk("tEXt", Buffer.from("Artist\0Example"))] : []),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]));
}

export async function studioFixture() {
  const paragraphs = [{ style: "h2", text: "Fasada" }, { style: "p", text: "Prozor gleda na vrt." }];
  const group = "tekst-" + (await codec.sha256(JSON.stringify(paragraphs))).slice(0, 20);
  const history = await Promise.all(paragraphs.map(async ({ text }, i) => ({
    v: 12, id: "evt_" + i, parent: i ? "evt_0" : null, project: "prj_test", source: { kind: "studio" },
    at: new Date(Date.UTC(2026, 11, 1, 8, i)).toISOString(), hash: await codec.sha256(text), group,
    type: "edit", timing: "sample", granularity: "action", privacy: "private", payload: null,
  })));
  const picture = (kind: "sketch" | "ink" | "model" | "image", color: number) => ({
    kind, title: kind, data: {}, history: null, fromVariant: null,
    assets: [{ name: "test.png", type: "image/png", bytes: testPng(288, false, 168, color) }],
  });
  const body = "povrsina = 8 * 4";
  const notebook = { nbformat: 4, nbformat_minor: 4, metadata: {},
    cells: [{ cell_type: "code", source: [body], execution_count: null, metadata: {}, outputs: [] }] };
  return codec.createPackage({
    studioVersion: "12.0.0", exportedAt: "2026-12-01T10:00:00.000Z",
    blocks: [
      { kind: "text", title: "Fasada", data: { format: "ductura-tekst-1", paragraphs }, assets: [], history, fromVariant: null },
      picture("sketch", 32), picture("ink", 64), picture("model", 128),
      { kind: "code", title: "Površina", data: { files: [{ name: "primjer.py", body }] }, history: null, fromVariant: null,
        assets: [{ name: "kod.ipynb", type: "application/x-ipynb+json", bytes: Uint8Array.from(Buffer.from(JSON.stringify(notebook))) }] },
      picture("image", 192),
    ],
  });
}
