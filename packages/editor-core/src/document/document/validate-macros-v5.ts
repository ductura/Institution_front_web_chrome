/**
 * The `formulaMacros` of document v5 (the server's docs/contracts/document-schema-v5.md §2.27), the same
 * rules the server keeps: whoever expands the list cannot be led round in a circle or into anything but
 * typesetting. Nothing is repaired.
 */
import { isAllowedText } from "./forbidden";
import {
  MAX_FORMULA_MACROS,
  MAX_FORMULA_MACRO_ARGS,
  MAX_FORMULA_MACRO_BODY_CODE_POINTS,
  MAX_FORMULA_MACRO_NAME_LETTERS,
  REFUSED_MACRO_COMMANDS,
  type FormulaMacro,
} from "./schema";
import type { ValidationError } from "./validate";
import { checkUnknownFields } from "./validate-sources";

const MACRO_FIELDS: ReadonlySet<string> = new Set(["name", "args", "body"]);
const MACRO_NAME = new RegExp(`^\\\\[A-Za-z]{1,${MAX_FORMULA_MACRO_NAME_LETTERS}}$`);
const REFUSED: ReadonlySet<string> = new Set(REFUSED_MACRO_COMMANDS.map((word) => `\\${word}`));
/** A command as TeX reads it (letters as far as they go, or one other character), or one character. */
const TOKEN = /\\(?:[A-Za-z]+|[^A-Za-z]|$)|[^\\]/gu;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const isMacroName = (value: unknown): value is string => typeof value === "string" && MACRO_NAME.test(value) && !REFUSED.has(value);
const isArgs = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_FORMULA_MACRO_ARGS;

/** Whether `body` only typesets: `args` is its number of arguments, `names` every name of the list. */
function isMacroBody(body: string, args: number, names: ReadonlySet<string>): boolean {
  const tokens = body.match(TOKEN) ?? [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token.startsWith("\\")) {
      // A lone `\` at the end would swallow what follows; `\@` reaches the inner commands of LaTeX.
      if (token === "\\" || token === "\\@" || REFUSED.has(token) || names.has(token)) return false;
    } else if (token === "#") {
      const argument = tokens[i + 1] ?? "";
      if (!/^[1-9]$/.test(argument) || Number(argument) > args) return false;
    } else if (token === "%" || (token === "^" && tokens[i + 1] === "^")) {
      // A comment hides a brace, and `^^` spells a character another way.
      return false;
    } else if (token === "{") {
      depth += 1;
    } else if (token === "}") {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

/** The macros as a fresh copy with sorted keys, or undefined when any of them is refused. */
export function validateFormulaMacros(value: unknown, path: string, errors: ValidationError[]): FormulaMacro[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_FORMULA_MACROS) {
    errors.push({ path, code: "FORMULA_MACROS_INVALID" });
    return undefined;
  }
  const before = errors.length;
  const items: unknown[] = Array.from(value);
  const names = new Set(items.map((item) => (isPlainObject(item) ? item.name : null)).filter(isMacroName));
  const seen = new Set<string>();
  const macros: FormulaMacro[] = [];
  items.forEach((item, index) => {
    const at = `${path}[${index}]`;
    if (!isPlainObject(item)) {
      errors.push({ path: at, code: "FORMULA_MACROS_INVALID" });
      return;
    }
    checkUnknownFields(item, MACRO_FIELDS, at, errors);
    const { name, args, body } = item;
    if (!isMacroName(name) || seen.has(name)) errors.push({ path: `${at}.name`, code: "FORMULA_MACRO_NAME_INVALID" });
    else seen.add(name);
    if (!isArgs(args)) errors.push({ path: `${at}.args`, code: "FORMULA_MACRO_ARGS_INVALID" });
    // Beside a wrong `args` the body is judged as if it could name any argument.
    const known = isArgs(args) ? args : MAX_FORMULA_MACRO_ARGS;
    if (!isAllowedText(body, MAX_FORMULA_MACRO_BODY_CODE_POINTS) || !isMacroBody(body, known, names)) {
      errors.push({ path: `${at}.body`, code: "FORMULA_MACRO_BODY_INVALID" });
    }
    macros.push({ args, body, name } as FormulaMacro);
  });
  return errors.length > before ? undefined : macros;
}
