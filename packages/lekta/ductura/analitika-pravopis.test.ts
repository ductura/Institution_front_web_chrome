// @vitest-environment happy-dom
// Ductura: analitika alata je zadano iskljucena, a pravopisna provjera radi kroz pogon iz adaptera
// s istim ishodom kao Lektina jezgra. Svaki slucaj uvozi svjez modul (moduli se sami pokrecu).
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRIVOLA = "lekta.analytics-consent.v1";
const BANNER = "lekta-tool-consent-banner";

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
  vi.resetModules();
});

describe("analitika alata u Ducturi", () => {
  it("bez prijenosa ne salje nista ni uz privolu i ne pita za privolu", async () => {
    localStorage.setItem(PRIVOLA, JSON.stringify("granted"));
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const { trackToolEvent } = await import("../src/tools/tool-analytics.ts");
      expect(await trackToolEvent("tool_view")).toBe(false);
      localStorage.clear();
      document.body.innerHTML = "";
      vi.resetModules();
      await import("../src/tools/tool-analytics.ts");
      expect(document.getElementById(BANNER)).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("Ductura adapteri ostavljaju analitiku iskljucenom", async () => {
    localStorage.setItem(PRIVOLA, JSON.stringify("granted"));
    const { postaviDucturaAdaptere } = await import("./adapteri.ts");
    postaviDucturaAdaptere({ poziv: async () => ({ status: 200, tijelo: {} }) });
    const { zadaniPrijenos } = await import("../src/integration/ductura-adapteri.ts");
    expect(zadaniPrijenos("analitika-alata")).toBeNull();
    const { trackToolEvent } = await import("../src/tools/tool-analytics.ts");
    expect(await trackToolEvent("tool_view")).toBe(false);
  });

  it("s postavljenim prijenosom salje isto tijelo kao Lekta (negativna kontrola zadanog stanja)", async () => {
    localStorage.setItem(PRIVOLA, JSON.stringify("granted"));
    // Paket nema zadano odredište (config/deployment.ts je bez URL-a), pa ga test zadaje izmišljenim URL-om.
    localStorage.setItem("lekta.production.v2.1", JSON.stringify({ analyticsEndpoint: "https://example.test/analytics-event" }));
    const posalji = vi.fn().mockResolvedValue({ ok: true, status: 204, json: async () => null });
    const { postaviPrijenos } = await import("../src/integration/ductura-adapteri.ts");
    postaviPrijenos("analitika-alata", posalji);
    const { trackToolEvent } = await import("../src/tools/tool-analytics.ts");
    expect(await trackToolEvent("tool_copy")).toBe(true);
    // Modul se pri uvozu sam pokrene i javi tool_view (Lekta isto), pa je tool_copy zadnji poziv.
    const [, init] = posalji.mock.calls.at(-1)!;
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toMatchObject({ event: "tool_copy", path: expect.any(String) });
  });
});

/** Lazni Hunspell: pravopisno ispravne su rijeci s popisa; prijedlozi su abecedno najblize. */
function lazniHunspell(rijeci: string[]) {
  const ispravne = new Set(rijeci);
  return {
    loadModule: async () => ({
      mountBuffer: (_b: Uint8Array, ime: string) => `/${ime}`,
      create: () => ({
        spell: (w: string) => ispravne.has(w.toLowerCase()),
        suggest: (w: string) => [...ispravne].filter((r) => r[0] === w[0]?.toLowerCase()).slice(0, 3),
      }),
    }),
  };
}

const ODLOMCI = [
  { index: 0, text: "Ovo je kratak odlomak bez gresaka." },
  { index: 1, text: "Ovdje je jedna pogreska: rjecnk." },
  { index: 2, text: "Brojevi 2024, kratice npr. i URL https://primjer.hr ostaju." },
];
const RIJECI = ["ovo", "je", "kratak", "odlomak", "bez", "gresaka", "ovdje", "jedna", "pogreska", "rjecnik", "brojevi", "kratice", "npr", "i", "url", "ostaju"];

describe("pravopisna provjera kroz pogon iz adaptera", () => {
  it("bez pogona javlja da nije dostupna, a s pogonom daje isti ishod kao Lektina jezgra", async () => {
    const runner = await import("../src/audits/spellcheck-runner.ts");
    await expect(runner.runHrSpellcheck(ODLOMCI)).rejects.toThrow("Pravopisna provjera nije dostupna.");
    const { postaviPravopisniPogon } = await import("../src/integration/ductura-adapteri.ts");
    const aff = vi.fn(async () => new Uint8Array([1]));
    const dic = vi.fn(async () => new Uint8Array([2]));
    const hunspell = lazniHunspell(RIJECI);
    postaviPravopisniPogon({ ucitajHunspell: async () => hunspell, aff, dic });
    // Nakon greske ponovni pokusaj radi (Lektin _loading se ponistava).
    const ductura = await runner.runHrSpellcheck(ODLOMCI);
    const { runSpellcheckHr } = await import("../src/audits/spellcheck-hr.ts");
    const factory = await hunspell.loadModule();
    const h = factory.create();
    const lekta = runSpellcheckHr(ODLOMCI, { correct: (w: string) => h.spell(w), suggest: (w: string) => h.suggest(w) });
    expect(ductura).toEqual(lekta);
    expect(ductura.findings.length).toBeGreaterThan(0);
    // Rjecnik i pogon se ucitavaju jednom po sesiji, kao u Lekti.
    await runner.runHrSpellcheck(ODLOMCI);
    expect([aff.mock.calls.length, dic.mock.calls.length]).toEqual([1, 1]);
  });
});
