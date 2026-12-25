// Naša aplikacija za usporedbu: izgradi je i pokrene kao na poslužitelju. U razvojnom načinu dio stilova stigne drugim
// redom ili uopće ne stigne, pa „bez razlika” ondje nije dokaz.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const OSNOVA = "/aplikacija";
/** Vlastita mapa: ne dira izgradnju ni razvojni način s kojima netko upravo radi. */
const IZLAZ = ".next/usporedba";
/** Odgovore daje `priprema` u pregledniku; na vratima 9 nitko ne sluša, pa nijedan zahtjev ne odlazi pravom poslužitelju. */
const OKOLINA = { INSTITUTION_SERVER_URL: "http://127.0.0.1:9", OIDC_ISSUER: "http://127.0.0.1:9/oidc", DUCTURA_NEXT_DIST_DIR: IZLAZ, NODE_ENV: "production" };

/** Adresa u opisu bez poslužitelja, npr. `/aplikacija/student`: aplikaciju tada izgradi i pokrene sam alat. */
export const jeNasa = (adresa) => new RegExp(`^${OSNOVA}(?:[/?#]|$)`).test(adresa);

/** Veza kojom razvojni poslužitelj (Next ili Vite) javlja izmjene; gotova izgradnja je nema. */
export const jeRazvojna = (adresa) => /\/_next\/(?:webpack-)?hmr(?:[/?#]|$)|\/@vite\/client(?:[?#]|$)/.test(adresa);

/** Program sa svim potomcima: preživjeli `next-server` inače bi odgovarao idućem mjerenju. */
export function pokreni(naredba, opcije) {
  const windows = process.platform === "win32";
  const p = spawn(process.execPath, naredba, { ...opcije, detached: !windows });
  const ugasi = () => {
    if (p.pid === undefined) return;
    if (windows) { spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" }); return; }
    try { process.kill(-p.pid, "SIGKILL"); } catch { /* skupina je već ugašena */ }
  };
  process.once("exit", ugasi);
  return { p, zatvori: () => { process.off("exit", ugasi); ugasi(); } };
}

const slobodnaVrata = () => new Promise((r, p) => {
  const s = createServer().once("error", p).listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => { r(port); }); });
});

/**
 * @param {string} repo
 * @param {{ izgradi?: boolean, javi?: (t: string) => void }} [opcije]  bez `izgradi` pokreće izgradnju koja već postoji
 * @returns {Promise<{ osnova: string, izgradeno: boolean, zatvori: () => void }>}
 */
export async function pokreniAplikaciju(repo, { izgradi = true, javi = () => {} } = {}) {
  const mapa = join(repo, "packages/app");
  const next = join(mapa, "node_modules/next/dist/bin/next");
  const env = { ...process.env, ...OKOLINA };
  if (izgradi) {
    javi("gradim aplikaciju (next build)");
    let ispis = "";
    const { p: gradnja, zatvori } = pokreni([next, "build"], { cwd: mapa, env, stdio: ["ignore", "pipe", "pipe"] });
    for (const t of [gradnja.stdout, gradnja.stderr]) t.on("data", (x) => { ispis = (ispis + x).slice(-3000); });
    const kod = await new Promise((r, p) => { gradnja.once("error", p).once("close", r); }).finally(zatvori);
    if (kod !== 0) throw new Error(`aplikacija se ne može izgraditi:\n${ispis}`);
  } else if (!existsSync(join(mapa, IZLAZ, "BUILD_ID"))) throw new Error("nema ranije izgradnje za usporedbu; pokreni bez --bez-izgradnje");
  const vrata = await slobodnaVrata();
  const osnova = `http://127.0.0.1:${vrata}`;
  const { p: posluzitelj, zatvori } = pokreni([next, "start", "--hostname", "127.0.0.1", "-p", String(vrata)], { cwd: mapa, env, stdio: "ignore" });
  for (const kraj = Date.now() + 60_000; ;) {
    const odgovara = await fetch(osnova + OSNOVA, { redirect: "manual" }).then(() => true, () => false);
    // Na ista vrata mogao je stati netko drugi; tada naš poslužitelj više ne radi, pa se tuđi odgovor ne mjeri.
    if (odgovara && posluzitelj.exitCode === null) break;
    if (posluzitelj.exitCode !== null || Date.now() > kraj) { zatvori(); throw new Error("izgrađena aplikacija se nije pokrenula"); }
    await new Promise((r) => { setTimeout(r, 200); });
  }
  return { osnova, izgradeno: izgradi, zatvori };
}
