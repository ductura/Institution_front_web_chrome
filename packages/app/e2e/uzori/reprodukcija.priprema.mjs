// Priprema za `pnpm uzor:usporedi`: lažni poslužitelj s oglednim zapisom prototipa (izmišljeni tekst, nikakvi stvarni podaci).
// Odgovori su snimljeni iz e2e lažnog poslužitelja (reprodukcija.rute.json); nijedna radnja ne mijenja stvarne podatke.
import { readFileSync } from "node:fs";

const { rute } = JSON.parse(readFileSync(new URL("./reprodukcija.rute.json", import.meta.url), "utf8"));

export default async (page, { tema }) => {
  await page.addInitScript((t) => {
    const postavi = () => document.documentElement?.setAttribute("data-theme", t);
    postavi();
    new MutationObserver(postavi).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-theme"] });
  }, tema);
  await page.route("**/api/v1/**", (r) => {
    const q = r.request();
    const url = new URL(q.url());
    const odgovor = rute[`${q.method()} ${url.pathname} ${q.postData() ?? ""}`] ?? rute[`${q.method()} ${url.pathname} `];
    if (odgovor === undefined) return r.fulfill({ status: 404, json: { error: "nije snimljeno" } });
    return r.fulfill({ status: odgovor.status, json: odgovor.body });
  });
};
