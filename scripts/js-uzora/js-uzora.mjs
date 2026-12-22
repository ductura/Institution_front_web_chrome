// Takes named functions of a prototype's script unchanged and puts them in a module of the app.
// Every difference from the source is one entry of `zamjene` with its reason; anything else stays as written.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const repo = new URL("../../", import.meta.url);

/** The last top-level declaration of each name wins, as it does when the browser runs the script. */
export function declarations(source) {
  const file = ts.createSourceFile("source.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const found = new Map();
  const walk = (statements) => {
    for (const s of statements) {
      if (ts.isFunctionDeclaration(s) && s.name) found.set(s.name.text, s.getText(file));
      else if (ts.isVariableStatement(s)) {
        const keyword = s.declarationList.flags & ts.NodeFlags.Const ? "const " : "let ";
        for (const d of s.declarationList.declarations) {
          if (!ts.isIdentifier(d.name)) continue;
          found.set(d.name.text, keyword + d.getText(file) + ";");
          enter(d.initializer);
        }
      } else if (ts.isExpressionStatement(s)) enter(s.expression);
    }
  };
  // The scripts keep their functions inside one immediately called arrow function.
  const enter = (node) => {
    const called = node && ts.isCallExpression(node) ? node.expression : null;
    const fn = called && ts.isParenthesizedExpression(called) ? called.expression : null;
    if (fn && ts.isArrowFunction(fn) && ts.isBlock(fn.body)) walk(fn.body.statements);
  };
  walk(file.statements);
  return found;
}

/** Keeps of a command switch (`if(a==='x')…`) only the branches of the named commands. */
export function onlyCommands(code, keep) {
  const file = ts.createSourceFile("part.js", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const cut = file.statements[0].body.statements.filter((s) => {
    if (!ts.isIfStatement(s)) return false;
    const names = [...s.expression.getText(file).matchAll(/\ba==='(\w+)'/g)].map((m) => m[1]);
    return names.length > 0 && !names.some((n) => keep.includes(n));
  });
  return cut.reverse().reduce((text, s) => text.slice(0, s.getFullStart()) + text.slice(s.end), code);
}

function check({ datoteka, sha256 }, source) {
  const sum = createHash("sha256").update(source).digest("hex");
  if (sum !== sha256) throw new Error(`${datoteka}: izvornik je promijenjen (${sum})`);
}

export function build(opis, read = (path) => readFileSync(new URL(path, repo), "utf8")) {
  const parts = [];
  if (opis.oznake) {
    const page = read(opis.oznake.datoteka);
    check(opis.oznake, page);
    const start = page.indexOf(opis.oznake.od), end = page.indexOf(opis.oznake.do);
    if (start < 0 || end <= start) throw new Error(`${opis.oznake.datoteka}: nema granica oznaka`);
    parts.push("const MARKUP=" + JSON.stringify(page.slice(start, end)) + ";");
  }
  const unused = new Set(opis.zamjene.map((_, i) => i));
  for (const izvor of opis.izvori) {
    const source = read(izvor.datoteka);
    check(izvor, source);
    const found = declarations(source);
    for (const name of izvor.uzmi) {
      let code = found.get(name);
      if (code === undefined) throw new Error(`${izvor.datoteka}: nema ${name}`);
      if (opis.naredbe?.[name]) code = onlyCommands(code, opis.naredbe[name]);
      opis.zamjene.forEach((z, i) => {
        if (z.u !== name) return;
        if (!z.razlog) throw new Error(`${name}: zamjena bez razloga`);
        const times = code.split(z.iz).length - 1;
        if (times !== (z.puta ?? 1)) throw new Error(`${name}: „${z.iz}” nađeno ${times} puta`);
        code = code.split(z.iz).join(z.sa);
        unused.delete(i);
      });
      parts.push(code);
    }
  }
  if (unused.size) throw new Error("Zamjene bez mjesta: " + [...unused].map((i) => opis.zamjene[i].u).join(", "));
  if (opis.ikone) check(opis.ikone, read(opis.ikone.datoteka));
  const glyphs = opis.ikone ? icons(read(opis.ikone.datoteka), parts.join("\n") + opis.pocetak + opis.kraj, opis.ikone.dodaj ?? []) : "";
  return `// Generirano: node scripts/js-uzora/js-uzora.mjs ${opis.naziv}. Ne mijenjaj ručno; promjene idu u opis.\n` +
    [glyphs, opis.oznake ? parts.shift() : "", opis.pocetak.trim(), ...parts, opis.kraj.trim()].filter(Boolean).join("\n") + "\n";
}

function icons(source, code, extra) {
  const all = new Function("window", source + "\n;return typeof GLYPHS==='undefined'?window.GLYPHS:GLYPHS")({});
  const used = Object.keys(all).filter((k) => extra.includes(k) || new RegExp(`['"]${k}['"]`).test(code));
  return "const GLYPHS=" + JSON.stringify(Object.fromEntries(used.map((k) => [k, all[k]])), null, 1) + ";";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2];
  if (!path) throw new Error("Navedi opis, npr. packages/app/src/host/student/submission/after/uzor/student.opis.mjs");
  const { default: opis } = await import(new URL(path, repo));
  writeFileSync(new URL(opis.izlaz, repo), build(opis));
}
