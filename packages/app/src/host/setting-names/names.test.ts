import { describe, expect, it } from "vitest";

import vectors from "../../../../../src/client/migration-contract-vectors.generated.json";
import catalog from "../../../../lekta/data/catalog/zagreb-catalog.json";
import profiles from "../../../../lekta/data/profiles/verified-profiles-heavy.json";
import { groupName, settingName, UNNAMED, valueName } from "./index";
import { FACULTIES, WORLD } from "./profiles.hr";

type Definition = { readonly key: string; readonly kind: string; readonly group?: string; readonly values?: readonly string[] };
const catalogue = (vectors as unknown as readonly { route: string; name: string; response: { body: { keys: readonly Definition[] } } }[])
  .find((v) => v.route === "settings.catalogue.get" && v.name === "catalogue")!.response.body.keys;

/** Faculties written better here than in the catalogue, by what the catalogue says: a diacritic, or the city. */
const CATALOGUE_SAYS: Readonly<Record<string, string>> = {
  arca: "Veleučilište Arca (Split)",
  biolos: "Odjel za biologiju, Sveučilište u Osijeku",
  btho: "Biotehnički odjel (UNISB)",
  evtos: "Evanđeosko teološko veleučilište (Osijek)",
  fesb: "Fakultet elektrotehnike, strojarstva i brodogradnje (FESB)",
  fizos: "Odjel za fiziku, Sveučilište u Osijeku",
  forenzika: "Fakultet za forenzičke znanosti",
  iv: "Istarsko veleučilište (Universita Istriana), Pula",
  kemos: "Odjel za kemiju, Sveučilište u Osijeku",
  mathos: "Fakultet primijenjene matematike i informatike (Osijek)",
  more: "Fakultet znanosti o moru",
  odhz: "Odjel društveno-humanističkih znanosti (UNISB)",
  oss: "Sveučilišni odjel za stručne studije (Split)",
  ozs: "Fakultet zdravstvenih znanosti (Split)",
  securus: "Veleučilište menadžmenta i sigurnosti Securus (Pula)",
  teho: "Tehnički odjel (UNISB)",
};

const enums = catalogue.filter((d) => d.kind === "enum");

describe("the names of the settings catalogue", () => {
  it("names every key and every group of the contract", () => {
    expect(catalogue.length).toBeGreaterThan(80);
    expect(catalogue.filter((d) => settingName(d.key) === UNNAMED.key).map((d) => d.key)).toEqual([]);
    expect(catalogue.filter((d) => d.group !== undefined && groupName(d.group) === UNNAMED.group).map((d) => d.group)).toEqual([]);
  });

  it("names every value of every enum of the contract", () => {
    expect(enums.length).toBeGreaterThan(20);
    const unnamed = enums.flatMap((d) => (d.values ?? []).filter((v) => valueName(d.key, v) === UNNAMED.value).map((v) => `${d.key}=${v}`));
    expect(unnamed).toEqual([]);
  });

  it("tells every key, and every value of one enum, apart", () => {
    const names = catalogue.map((d) => settingName(d.key));
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    for (const d of enums) {
      const values = (d.values ?? []).map((v) => valueName(d.key, v));
      expect(values.filter((n, i) => values.indexOf(n) !== i), d.key).toEqual([]);
    }
  });

  it("never addresses the reader where an institution sets the value for its users", () => {
    expect(settingName("messages.allow_from")).toBe("Tko može započeti razgovor s vama");
    expect(settingName("messages.allow_from", "institution")).toBe("Tko može započeti razgovor s korisnikom");
    const names = catalogue.map((d) => settingName(d.key, "institution"));
    expect(names.filter((n) => /\b(vam|vama|vas|vaš\S*|ste)\b/i.test(n))).toEqual([]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    expect(settingName("nova.postavka", "institution")).toBe("Postavka bez naziva");
  });

  it("calls a limit a limit, and a paste an event of its own only where it is shown", () => {
    for (const d of catalogue.filter((k) => k.key.startsWith("network.rate_limit_"))) expect(settingName(d.key)).toMatch(/^Najviše /);
    expect(settingName("thresholds.paste_event_chars")).toBe("Lijepljenje koje se prikazuje kao zaseban događaj (više od, znakova)");
  });

  it("shows a key, a group or a value without a name in one readable way, never raw", () => {
    expect(settingName("nova.postavka")).toBe("Postavka bez naziva");
    expect(settingName("constructor")).toBe("Postavka bez naziva");
    expect(valueName("constructor", "constructor")).toBe("Vrijednost bez naziva");
    expect(groupName("nova")).toBe("Ostalo");
    expect(groupName("constructor")).toBe("Ostalo");
    expect(groupName(null)).toBe("Ostalo");
    expect(valueName("citation.style", "harvard")).toBe("Harvard");
    expect(valueName("citation.style", "iso690")).toBe("ISO 690");
    expect(valueName("citation.style", "novi")).toBe("Vrijednost bez naziva");
    expect(valueName("lekta.profile", "fpzg-novi_studij-diplomski")).toBe("Vrijednost bez naziva");
    expect(valueName("locale.time_zone", "Asia/Tokyo")).toBe("Vrijednost bez naziva");
  });

  it("writes on/off values and numbers", () => {
    expect([valueName("sound.enabled", true), valueName("sound.enabled", false), valueName("sound.volume", 60)]).toEqual(["uključeno", "isključeno", "60"]);
  });

  it("composes a profile from the faculty, the study and the kind of work", () => {
    expect(valueName("lekta.profile", "fpzg-politologija-diplomski")).toBe("Fakultet političkih znanosti, Politologija: diplomski rad");
    expect(valueName("lekta.profile", "fer-zavrsni")).toBe("Fakultet elektrotehnike i računarstva: završni rad");
    expect(valueName("lekta.profile", "dizajn-diplomski")).toBe("Arhitektonski fakultet, Dizajn: diplomski rad");
  });

  it("calls the faculties what the Lekta catalogue calls them", () => {
    const official = new Map<string, string>();
    const walk = (node: unknown): void => {
      if (typeof node !== "object" || node === null) return;
      const { id, name } = node as { id?: unknown; name?: unknown };
      if (typeof id === "string" && typeof name === "string") official.set(id, name);
      Object.values(node).forEach(walk);
    };
    walk(catalog);
    for (const [id, name] of Object.entries(FACULTIES)) {
      expect(official.get(id), id).toBe(CATALOGUE_SAYS[id] ?? name);
      expect(CATALOGUE_SAYS[id], id).not.toBe(name);
    }
    expect(Object.keys(CATALOGUE_SAYS).filter((id) => !(id in FACULTIES))).toEqual([]);
  });

  it("names every rule profile Lekta has, by its own faculty, and tells them apart", () => {
    const all = Object.entries(profiles as Readonly<Record<string, { readonly unitId: string }>>);
    expect(all.length).toBeGreaterThan(480);
    const names = all.map(([id]) => valueName("lekta.profile", id));
    expect(all.filter((_, i) => names[i] === UNNAMED.value).map(([id]) => id)).toEqual([]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    const unit = (unitId: string): string | undefined => FACULTIES[unitId] ?? WORLD[unitId];
    expect(all.filter(([, p], i) => ![",", ":"].some((end) => names[i]!.startsWith(`${unit(p.unitId)}${end}`))).map(([id]) => id)).toEqual([]);
  });

  it("names a profile outside Croatia by its faculty and university", () => {
    expect(valueName("lekta.profile", "ba-unsa-alu-zavrsni")).toBe("Akademija likovnih umjetnosti, Univerzitet u Sarajevu: završni rad");
    expect(valueName("lekta.profile", "ba-unibl-med-diplomski-magistarski")).toMatch(/: magistarski rad$/);
    expect(valueName("lekta.profile", "ba-nepostojeci-diplomski")).toBe(UNNAMED.value);
  });

  it("names a profile whose id starts with a university, or ends with the language", () => {
    expect(valueName("lekta.profile", "unisb-sfsb-zavrsni")).toBe("Strojarski fakultet u Slavonskom Brodu: završni rad");
    expect(valueName("lekta.profile", "libertas-diplomski-en")).toBe("Sveučilište Libertas: diplomski rad na engleskom");
  });
});
