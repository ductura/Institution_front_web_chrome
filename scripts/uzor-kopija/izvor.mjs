// Izvornici prototipa s prikovanog commita: iz lokalnog klona (git objekti, ne radna mapa) ili s GitHuba.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

export function izKlona(klon, commit) {
  const git = (...a) => execFileSync("git", ["-C", klon, ...a], { maxBuffer: 256 << 20, stdio: ["ignore", "pipe", "pipe"] });
  try {
    git("cat-file", "-e", `${commit}^{commit}`);
  } catch {
    throw new Error(`klon nema commit ${commit}; dohvati ga u klonu ili pokreni bez --klon (GitHub)`);
  }
  return {
    async popis(mapa) {
      const sve = git("ls-tree", "-r", "-z", "--full-tree", "--name-only", commit, "--", mapa).toString("utf8");
      return sve.split("\0").filter(Boolean);
    },
    async citaj(putanja) { return git("cat-file", "blob", `${commit}:${putanja}`); },
  };
}

/** Javni repo ne treba token; GITHUB_TOKEN ili GH_TOKEN koristi se samo za popis datoteka. */
export function sGitHuba(repo, commit, dohvati = fetch) {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  let stablo;
  const zahtjev = async (url, zaglavlja = {}) => {
    const r = await dohvati(url, { headers: { "User-Agent": "uzor-kopija", ...zaglavlja } });
    if (!r.ok) throw new Error(`GitHub ${r.status} za ${url}`);
    return r;
  };
  const ucitaj = () => (stablo ??= (async () => {
    const t = await (await zahtjev(`https://api.github.com/repos/${repo}/git/trees/${commit}?recursive=1`, token ? { Authorization: `Bearer ${token}` } : {})).json();
    if (t.truncated) throw new Error("GitHub je skratio popis datoteka; koristi --klon");
    return new Map(t.tree.filter((u) => u.type === "blob").map((u) => [u.path, u.sha]));
  })());
  return {
    async popis(mapa) { return [...(await ucitaj()).keys()].filter((p) => p === mapa || p.startsWith(`${mapa}/`)); },
    async citaj(putanja) {
      const sha = (await ucitaj()).get(putanja);
      if (!sha) throw new Error(`nema datoteke ${putanja} u ${repo}@${commit.slice(0, 12)}`);
      const url = `https://raw.githubusercontent.com/${repo}/${commit}/${putanja.split("/").map(encodeURIComponent).join("/")}`;
      const bajtovi = Buffer.from(await (await zahtjev(url)).arrayBuffer());
      if (createHash("sha1").update(`blob ${bajtovi.length}\0`).update(bajtovi).digest("hex") !== sha) throw new Error(`${putanja}: dohvaćeni bajtovi nisu jednaki onima u commitu`);
      return bajtovi;
    },
  };
}
