// The host loads KaTeX on demand (src/host/editor/formula/katex.ts); tests that draw formulas expect it to be there.
// The loading itself is covered by katex.test.ts, which starts from fresh modules.
import { loadKatex } from "./src/host/editor/formula/katex.ts";

await loadKatex();
