// The only value import of KaTeX in the host; katex.ts loads this file when a formula is first needed.
import katex from "katex";
// ED-128: \ce{...} and \pu{...} of mhchem (prototype acad.js "Kemijske formule"); a macro set of the same package.
import "katex/contrib/mhchem";
import { boundKatex } from "../../../../../../src/components/editor/rich/blocks/katex-bound.ts";

boundKatex(katex);

export default katex;
