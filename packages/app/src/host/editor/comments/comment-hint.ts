// ED-POB-181: a frequent mentor comment is recognised by its own words; an unknown comment gets nothing.
import { commentsHr } from "./messages.hr";

type Hint = Readonly<{ ask: string; checks: readonly string[] }>;
const t = commentsHr.hint;
const KNOWN: readonly (readonly [RegExp, Hint])[] = [
  [/(?<!\p{L})(proširi|razradi)(te)?(?!\p{L})/u, t.expand],
  [/(?<!\p{L})(argumentiraj|potkrijepi|obrazloži)(te)?(?!\p{L})/u, t.argue],
  [/(?<!\p{L})(nejasno|nije jasno)(?!\p{L})/u, t.unclear],
  [/(?<!\p{L})(izvor\s*\?|(nedostaje|dodaj(te)?|navedi(te)?) izvor(?!\p{L}))/u, t.source],
];

export function commentHint(text: string): Hint | null {
  const value = text.toLocaleLowerCase("hr");
  return KNOWN.find(([words]) => words.test(value))?.[1] ?? null;
}
