import { spawnSync } from "node:child_process";

/**
 * Primjenjuje PRILAGODBE.patch u kopiji Lektina koda (`cwd`). Kad ne prolazi, baca čitljivu grešku s datotekama:
 * najčešće je Lekta u novom izdanju usvojila tu izmjenu, pa se blok uklanja iz zakrpe. Git tada ne mijenja ništa.
 */
export function primijeniPrilagodbe(zakrpa, cwd) {
  // Zakrpa ima a/a/ i b/b/ prefikse (git diff --no-index a b), zato -p2.
  // core.autocrlf=false: on Windows git apply would otherwise write CRLF into patched files, and CI rejects CRLF in the index.
  const r = spawnSync("git", ["-c", "core.autocrlf=false", "apply", "--whitespace=nowarn", "-p2", zakrpa], { cwd, encoding: "utf8" });
  if (r.status === 0) return;
  const poruka = (r.stderr || r.error?.message || "").trim();
  const datoteke = [...new Set([...poruka.matchAll(/^error: (?:patch failed: )?(\S+?)(?::\d+$|: )/gm)].map((m) => m[1]))];
  throw new Error(
    [
      `PRILAGODBE.patch se ne primjenjuje na ovo izdanje: ${datoteke.join(", ") || "nepoznata datoteka"}.`,
      "Provjeri je li Lekta usvojila tu izmjenu; tada ukloni taj blok iz zakrpe. Inače ga uskladi s novim kodom.",
      poruka,
    ].join("\n"),
  );
}
