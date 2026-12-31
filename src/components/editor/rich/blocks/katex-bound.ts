/**
 * A bound on how much text a formula may expand to. KaTeX's `maxExpand` counts expansions, not what
 * they produce, so this counts the tokens its macro expander puts on its stack, per formula. Arguments
 * are counted before they are copied into a macro body. It is installed on the expander itself, so
 * every drawing and every check of a formula is held to it, macros of the document included.
 */

export const MAX_EXPANDED_TOKENS = 50_000;

export class TexTooLargeError extends Error {
  constructor() {
    super("Formula expands to too much text");
    this.name = "TexTooLargeError";
  }
}

export const isTexTooLarge = (error: unknown): boolean => error instanceof TexTooLargeError;

let limit = MAX_EXPANDED_TOKENS;

/** For tests only: a low bound, so that they need no large input. No argument restores the real one. */
export function setExpansionLimit(tokens: number = MAX_EXPANDED_TOKENS): void {
  limit = tokens;
}

type Token = { text: string };
type Expander = {
  produced?: number;
  /** How often the macro being expanded uses each of its arguments. */
  uses?: number[] | null;
  pushTokens(tokens: Token[]): void;
  consumeArgs(count: number, delimiters?: unknown): Token[][];
  _getExpansion(name: string): { tokens?: Token[] } | null | undefined;
};
type Katex = { renderToString(tex: string, options?: object): string };

const BOUND = Symbol.for("katex-bound.installed");

/** `body` is in stack order, last token first, which is how the expander walks it. */
function argumentUses(body: Token[]): number[] {
  const uses: number[] = [];
  for (let i = body.length - 1; i > 0; i -= 1) {
    if (body[i]!.text !== "#") continue;
    const next = body[--i]!.text;
    if (/^[1-9]$/.test(next)) uses[Number(next) - 1] = (uses[Number(next) - 1] ?? 0) + 1;
  }
  return uses;
}

/** Installs the bound once per copy of KaTeX. */
export function boundKatex(katex: Katex): void {
  let found: (Expander & { [BOUND]?: true }) | null = null;
  // A macro given as a function receives the expander: the one public way to reach it.
  katex.renderToString("\\ductusbound", {
    macros: { "\\ductusbound": (context: object) => { found = Object.getPrototypeOf(context); return ""; } },
  });
  const proto = found as (Expander & { [BOUND]?: true }) | null;
  // A KaTeX without these would draw unbounded, so it does not draw at all.
  if (!proto?.pushTokens || !proto.consumeArgs || !proto._getExpansion) throw new Error("KaTeX expander not found");
  if (proto[BOUND]) return;
  proto[BOUND] = true;
  const { pushTokens, consumeArgs, _getExpansion } = proto;
  proto.pushTokens = function (tokens) {
    this.produced = (this.produced ?? 0) + tokens.length;
    if (this.produced > limit) throw new TexTooLargeError();
    pushTokens.call(this, tokens);
  };
  proto._getExpansion = function (name) {
    this.uses = null;
    const expansion = _getExpansion.call(this, name);
    this.uses = expansion?.tokens ? argumentUses(expansion.tokens) : null;
    return expansion;
  };
  proto.consumeArgs = function (count, delimiters) {
    const uses = this.uses;
    this.uses = null;
    const args = consumeArgs.call(this, count, delimiters);
    if (uses) {
      const pasted = uses.reduce((sum, times, i) => sum + (times ?? 0) * (args[i]?.length ?? 0), this.produced ?? 0);
      if (pasted > limit) throw new TexTooLargeError();
    }
    return args;
  };
}
