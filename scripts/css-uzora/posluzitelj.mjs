// Poslužuje mapu uzora na ovom računalu dok usporedba traje. Preko `file:` preglednik ne učitava fontove
// i okvire drži odvojenima, pa uzor ne bi izgledao kao na poslužitelju.
import { readFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";

const VRSTE = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".woff2": "font/woff2", ".woff": "font/woff", ".pdf": "application/pdf", ".wasm": "application/wasm" };

/**
 * @param {string} datoteka  HTML uzora
 * @param {string} [mapa]  najviša mapa koju stranica smije čitati; zadano je mapa iznad one u kojoj je HTML
 */
export async function posluzi(datoteka, mapa = dirname(dirname(datoteka))) {
  const korijen = resolve(mapa);
  const put = relative(korijen, resolve(datoteka));
  if (put.startsWith("..") || isAbsolute(put)) throw new Error("adresa nije unutar polja „mapa”");
  // Zbroj svega što je stranica doista dobila: isti uzor daje isti otisak na svakom računalu.
  const posluzeno = new Map();
  const pravi = await realpath(korijen).catch(() => korijen);
  const server = createServer(async (zahtjev, odgovor) => {
    try {
      const trazeno = resolve(join(korijen, decodeURIComponent(new URL(zahtjev.url, "http://x").pathname)));
      if (trazeno !== korijen && !trazeno.startsWith(korijen + sep)) throw new Error("izvan mape");
      // Simbolička veza u mapi uzora ne smije voditi izvan nje.
      const stvarno = await realpath(trazeno);
      if (stvarno !== pravi && !stvarno.startsWith(pravi + sep)) throw new Error("izvan mape");
      const tijelo = await readFile(stvarno);
      posluzeno.set(relative(korijen, trazeno).split(sep).join("/"), createHash("sha256").update(tijelo).digest("hex"));
      odgovor.writeHead(200, { "content-type": VRSTE[extname(trazeno).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" }).end(tijelo);
    } catch {
      // Preglednik sam traži ikonu stranice; njezin izostanak nije greška uzora.
      odgovor.writeHead(zahtjev.url === "/favicon.ico" ? 204 : 404).end();
    }
  });
  await new Promise((r, p) => { server.once("error", p); server.listen(0, "127.0.0.1", r); });
  return { osnova: `http://127.0.0.1:${server.address().port}/${put.split(sep).map(encodeURIComponent).join("/")}`, otisak: () => createHash("sha256").update([...posluzeno].map((x) => x.join(" ")).sort().join("\n")).digest("hex"), zatvori: () => { server.closeAllConnections(); return new Promise((r) => { server.close(r); }); } };
}
