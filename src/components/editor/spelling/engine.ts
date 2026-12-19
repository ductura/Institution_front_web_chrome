/**
 * The Croatian Hunspell dictionary, read from the local static files in
 * packages/app/public/dictionaries/hr (53 711 words, LGPL-2.1 or SISSL, see LICENSE.txt),
 * served by the host under its basePath (SpellingHost passes that base).
 * The checker is the pure JavaScript reader of .aff/.dic from @ductura/lekta (LEKTA-PRAVOPIS-JS):
 * no WebAssembly, so the page policy needs neither 'wasm-unsafe-eval' nor data: fetches.
 * Our own additions (LEKTA-PRAVOPIS-DOPUNE, packages/lekta/dict/hr-dopune.ts) are bundled with the code and
 * added in memory; they only add words and never change a verdict of the dictionary.
 * Nothing about the work is sent anywhere: the only requests are the two
 * dictionary files (WEB-1104).
 */
import { createSpellEngine, dodajDopune } from "@ductura/lekta/spell";

import type { Speller } from "./words";

export const DICTIONARY_BASE = "/dictionaries/hr";

type Fetch = (url: string) => Promise<{ ok: boolean; arrayBuffer(): Promise<ArrayBuffer> }>;

/** Builds a checker from the bytes of a Hunspell .aff and .dic. */
export async function createSpeller(aff: ArrayBuffer | Uint8Array, dic: ArrayBuffer | Uint8Array): Promise<Speller> {
  const bytes = (b: ArrayBuffer | Uint8Array) => (b instanceof Uint8Array ? b : new Uint8Array(b));
  const engine = createSpellEngine(bytes(aff), bytes(dic));
  dodajDopune(engine);
  const cache = new Map<string, boolean>();
  return {
    correct(word) {
      let v = cache.get(word);
      if (v === undefined) { v = engine.spell(word); cache.set(word, v); }
      return v;
    },
    suggest: (word) => engine.suggest(word),
  };
}

let loading: Promise<Speller> | null = null;

/** Fetches the two local files once per page; a failed load can be retried. */
export function loadHrSpeller(fetcher: Fetch = (u) => fetch(u, { credentials: "omit" }), base: string = DICTIONARY_BASE): Promise<Speller> {
  loading ??= (async () => {
    const [aff, dic] = await Promise.all([`${base}/hr.aff`, `${base}/hr.dic`].map(async (url) => {
      const r = await fetcher(url);
      if (!r.ok) throw new Error(`dictionary ${url}`);
      return r.arrayBuffer();
    }));
    return createSpeller(aff!, dic!);
  })().catch((e) => { loading = null; throw e; });
  return loading;
}
