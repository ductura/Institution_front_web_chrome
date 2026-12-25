// Naša aplikacija za usporedbu: izgradi je i pokrene kao na poslužitelju. U razvojnom načinu dio stilova stigne drugim
// redom ili uopće ne stigne, pa „bez razlika” ondje nije dokaz.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const OSNOVA = "/aplikacija";
/** Odgovore daje `priprema` u pregledniku; na vratima 9 nitko ne sluša, pa nijedan zahtjev ne odlazi pravom poslužitelju. */
const OKOLINA = { INSTITUTION_SERVER_URL: "http://127.0.0.1:9", OIDC_ISSUER: "http://127.0.0.1:9/oidc" };

/** Adresa u opisu bez poslužitelja, npr. `/aplikacija/student`: aplikaciju tada izgradi i pokrene sam alat. */
export const jeNasa = (adresa) => new RegExp(`^${OSNOVA}(?:[/?#]|$)`).test(adresa);

/** Veza kojom razvojni poslužitelj (Next ili Vite) javlja izmjene; gotova izgradnja je nema. */
export const jeRazvojna = (adresa) => /\/_next\/(?:webpack-)?hmr(?:[/?#]|$)|\/@vite\/client(?:[?#]|$)/.test(adresa);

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
  const env = { ...process.env, ...OKOLINA, NODE_ENV: "production" };
  if (izgradi) {
    javi("gradim aplikaciju (next build)");
    let ispis = "";
    const gradnja = spawn(process.execPath, [next, "build"], { cwd: mapa, env, stdio: ["ignore", "pipe", "pipe"] });
    for (const t of [gradnja.stdout, gradnja.stderr]) t.on("data", (x) => { ispis = (ispis + x).slice(-3000); });
    const kod = await new Promise((r, p) => { gradnja.once("error", p).once("close", r); });
    if (kod !== 0) throw new Error(`aplikacija se ne može izgraditi:\n${ispis}`);
  } else if (!existsSync(join(mapa, ".next/BUILD_ID"))) throw new Error("nema gotove izgradnje aplikacije; pokreni bez --bez-izgradnje");
  const vrata = await slobodnaVrata();
  const osnova = `http://127.0.0.1:${vrata}`;
  const posluzitelj = spawn(process.execPath, [next, "start", "--hostname", "127.0.0.1", "-p", String(vrata)], { cwd: mapa, env, stdio: "ignore" });
  const ugasi = () => { posluzitelj.kill(); };
  process.once("exit", ugasi);
  const zatvori = () => { process.off("exit", ugasi); ugasi(); };
  for (const kraj = Date.now() + 60_000; ;) {
    if (await fetch(osnova + OSNOVA, { redirect: "manual" }).then(() => true, () => false)) break;
    if (posluzitelj.exitCode !== null || Date.now() > kraj) { zatvori(); throw new Error("izgrađena aplikacija se nije pokrenula"); }
    await new Promise((r) => { setTimeout(r, 200); });
  }
  return { osnova, izgradeno: izgradi, zatvori };
}
