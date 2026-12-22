// Mjesta spajanja i interpolacije u HTML-u, čitane TypeScript parserom.
// Pravilo: „u redu” je samo ono što se može dokazati (doslovni tekst, broj, poziv prepoznate zaštite).
// Sve ostalo je „nezasticeno” (podatak ide ravno u HTML) ili „provjeri” (parser ne može zaključiti).
import ts from "typescript";

const S = { r: 0, stanje: "sigurno" };
const E = { r: 1, stanje: "zasticeno" };
const P = (zasto) => ({ r: 2, stanje: "provjeri", zasto });
const N = (zasto) => ({ r: 3, stanje: "nezasticeno", zasto });
const gore = (...k) => k.reduce((a, b) => (b.r > a.r ? b : a), S);

const OZNAKA = /<\/?[a-zA-Z!]|["'\s]\/?>|^\/?>|(?:^|\s)[a-zA-Z][\w-]*=["']/;
const PRIMA_HTML = new Set(["innerHTML", "outerHTML", "srcdoc"]);
const PRIMA_HTML_POZIV = { insertAdjacentHTML: 1, createContextualFragment: 0, setHTMLUnsafe: 0, write: 0, writeln: 0 };
const BROJ = new Set(["toFixed", "indexOf", "lastIndexOf", "findIndex", "includes", "startsWith", "endsWith", "has", "some", "every", "test", "getTime"]);
const ISTI = new Set(["filter", "slice", "sort", "reverse", "toSorted", "toReversed", "flat", "trim", "toUpperCase", "toLowerCase", "toLocaleUpperCase", "repeat", "substring", "substr", "at", "charAt", "split", "find", "normalize"]);

const sazmi = (t, n = 110) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const ogoli = (n) => { while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) n = n.expression; return n; };
const jeFunkcija = (n) => n && (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n));
const jeZbroj = (n) => ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken;
const imeSvojstva = (n) => ts.isPropertyAccessExpression(n) ? n.name.text : ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : null;

/** Sadržaj <script> blokova HTML datoteke; ostalo postaje prazan redak, pa brojevi redaka ostaju. */
function skripteIzHtmla(html) {
  let izlaz = "", od = 0;
  for (const m of html.matchAll(/(<script\b([^>]*)>)([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=|type\s*=\s*["']?(?:application\/(?:ld\+)?json|text\/template)/i.test(m[2])) continue;
    const pocetak = m.index + m[1].length;
    izlaz += html.slice(od, pocetak).replace(/[^\n]/g, " ") + m[3];
    od = pocetak + m[3].length;
  }
  return izlaz + html.slice(od).replace(/[^\n]/g, " ");
}

function program(datoteke) {
  const izvori = new Map(datoteke.map((d, i) => {
    const ime = `/u/${i}${d.ime.endsWith(".mjs") ? ".mjs" : ".js"}`;
    const tekst = d.ime.endsWith(".html") ? skripteIzHtmla(d.tekst) : d.tekst;
    return [ime, ts.createSourceFile(ime, tekst, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)];
  }));
  const host = {
    getSourceFile: (ime) => izvori.get(ime), getDefaultLibFileName: () => "lib.d.ts", writeFile() {}, getCurrentDirectory: () => "/",
    getDirectories: () => [], fileExists: (ime) => izvori.has(ime), readFile: (ime) => izvori.get(ime)?.text,
    getCanonicalFileName: (ime) => ime, useCaseSensitiveFileNames: () => true, getNewLine: () => "\n",
  };
  const p = ts.createProgram([...izvori.keys()], { allowJs: true, checkJs: false, noLib: true, noResolve: true, noEmit: true, target: ts.ScriptTarget.Latest }, host);
  return { p, checker: p.getTypeChecker(), izvori: [...izvori.values()] };
}

/**
 * @param {{ ime: string, tekst: string }[]} datoteke .js, .mjs, .cjs i .html jednog zaslona (dijele globalni doseg)
 * @param {{ zastita?: string[] }} postavke imena funkcija zaštite čiju definiciju zaslon nema (uvoz iz aplikacije)
 */
export function analiziraj(datoteke, { zastita = [] } = {}) {
  const { p, checker, izvori } = program(datoteke);
  const imeDatoteke = new Map(izvori.map((sf, i) => [sf, datoteke[i].ime]));
  const mjesta = [], nalazi = [];
  let zasticenih = 0;
  const mjestoCvora = (n) => {
    const sf = n.getSourceFile();
    return { datoteka: imeDatoteke.get(sf), redak: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1 };
  };
  const zabiljezi = (vrsta, n, isjecak = n.parent?.getText() ?? n.getText()) => mjesta.push({ vrsta, ...mjestoCvora(n), isjecak: sazmi(isjecak) });

  const simbol = (n) => {
    if (ts.isShorthandPropertyAssignment(n.parent) && n.parent.name === n) return checker.getShorthandAssignmentValueSymbol(n.parent);
    return checker.getSymbolAtLocation(ts.isPropertyAccessExpression(n) ? n.name : n);
  };

  // Sve vrijednosti koje varijabla može dobiti i sva mjesta na kojima se simbol spominje.
  const vrijednosti = new Map(), spominje = new Map();
  const dodaj = (mapa, kljuc, v) => { if (kljuc) (mapa.get(kljuc) ?? mapa.set(kljuc, []).get(kljuc)).push(v); };
  const obidji = (n, f) => { f(n); ts.forEachChild(n, (d) => obidji(d, f)); };
  for (const sf of izvori) obidji(sf, (n) => {
    if (ts.isIdentifier(n)) dodaj(spominje, simbol(n), n);
    if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
      let cilj = n.left;
      if (ts.isElementAccessExpression(cilj)) cilj = cilj.expression;
      if (ts.isIdentifier(cilj)) dodaj(vrijednosti, simbol(cilj), n.right);
      else if (ts.isArrayLiteralExpression(cilj) || ts.isObjectLiteralExpression(cilj)) obidji(cilj, (d) => { if (ts.isIdentifier(d)) dodaj(vrijednosti, simbol(d), null); });
    }
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ["push", "unshift", "splice"].includes(n.expression.name.text) && ts.isIdentifier(n.expression.expression)) {
      for (const a of n.arguments.slice(n.expression.name.text === "splice" ? 2 : 0)) dodaj(vrijednosti, simbol(n.expression.expression), a);
    }
  });

  const naProzoru = (n) => ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && ["window", "self", "globalThis"].includes(n.expression.text);
  // `window.X = …` i `Object.assign(window.X, …)`: tako skripte jedna drugoj daju funkcije.
  const izlozeno = new Map();
  for (const sf of izvori) obidji(sf, (n) => {
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && naProzoru(n.left)) dodaj(izlozeno, n.left.name.text, n.right);
  });

  /** Doslovni objekti koji mogu biti vrijednost izraza; prazno kad ih ne mogu naći. */
  function objekti(n, put = new Set()) {
    if (!n || put.has(n)) return [];
    put.add(n);
    n = ogoli(n);
    if (ts.isObjectLiteralExpression(n)) return [n];
    if (naProzoru(n)) return (izlozeno.get(n.name.text) ?? []).flatMap((v) => objekti(v, put));
    if (ts.isBinaryExpression(n)) {
      return n.operatorToken.kind === ts.SyntaxKind.EqualsToken ? objekti(n.right, put) : [...objekti(n.left, put), ...objekti(n.right, put)];
    }
    if (ts.isCallExpression(n)) {
      const f = ogoli(n.expression);
      return jeFunkcija(f) ? povrati(f).flatMap((v) => objekti(v, put)) : [];
    }
    if (!ts.isIdentifier(n)) return [];
    // Ime bez deklaracije je ono što je netko stavio na window.
    if (!simbol(n)?.declarations?.length) return (izlozeno.get(n.text) ?? []).flatMap((v) => objekti(v, put));
    return simbol(n).declarations.flatMap((d) => (ts.isVariableDeclaration(d) && d.initializer ? objekti(d.initializer, put) : []));
  }

  /** Funkcije pod imenom svojstva u objektima; null kad ih nema ili nešto nije funkcija. */
  function clanovi(izraz, ime, dubina) {
    const sve = objekti(izraz).flatMap((o) => o.properties.filter((x) => x.name && x.name.getText() === ime));
    if (sve.length === 0) return null;
    const nadjene = sve.flatMap((x) => {
      if (ts.isMethodDeclaration(x)) return [x];
      const v = ts.isShorthandPropertyAssignment(x) ? x.name : ts.isPropertyAssignment(x) ? ogoli(x.initializer) : null;
      if (v && jeFunkcija(v)) return [v];
      return (v && ts.isIdentifier(v) && funkcije(v, dubina)) || [null];
    });
    return nadjene.every(Boolean) ? nadjene : null;
  }

  /** Funkcije na koje ime pokazuje; null kad nešto od toga nije funkcija. */
  function funkcije(izraz, dubina = new Set()) {
    const s = ts.isIdentifier(izraz) || ts.isPropertyAccessExpression(izraz) ? simbol(izraz) : null;
    if (!s?.declarations?.length) return ts.isPropertyAccessExpression(izraz) ? clanovi(izraz.expression, izraz.name.text, dubina) : null;
    const nadjene = s.declarations.flatMap((d) => {
      if (jeFunkcija(d)) return d;
      // `const { h, icon } = window.D30`
      if (ts.isBindingElement(d) && ts.isObjectBindingPattern(d.parent) && !dubina.has(d)) return clanovi(d.parent.parent.initializer, (d.propertyName ?? d.name).getText(), new Set(dubina).add(d)) ?? [null];
      if (ts.isShorthandPropertyAssignment(d) && !dubina.has(d)) return funkcije(d.name, new Set(dubina).add(d)) ?? [null];
      if (ts.isPropertyAssignment(d) && ts.isIdentifier(ogoli(d.initializer)) && !dubina.has(d)) return funkcije(ogoli(d.initializer), new Set(dubina).add(d)) ?? [null];
      if (ts.isVariableDeclaration(d) && d.initializer && ts.isIdentifier(d.initializer) && !dubina.has(d)) return funkcije(d.initializer, new Set(dubina).add(d)) ?? [null];
      if ((ts.isVariableDeclaration(d) || ts.isPropertyAssignment(d)) && d.initializer && jeFunkcija(ogoli(d.initializer))) return ogoli(d.initializer);
      return null;
    });
    return nadjene.every(Boolean) && !(vrijednosti.get(s) ?? []).some((v) => !v || !jeFunkcija(ogoli(v))) ? nadjene : null;
  }

  function povrati(f) {
    if (!f.body) return [];
    if (!ts.isBlock(f.body)) return [f.body];
    const sve = [];
    const hodaj = (n) => {
      if (jeFunkcija(n)) return;
      if (ts.isReturnStatement(n) && n.expression) sve.push(n.expression);
      ts.forEachChild(n, hodaj);
    };
    ts.forEachChild(f.body, hodaj);
    return sve;
  }

  /** Zaštita je funkcija čiji svaki povrat globalno mijenja `<` u `&lt;`; bez `&quot;` ne štiti atribute. */
  function zastitaTijelom(f) {
    const r = povrati(f);
    if (r.length === 0 || f.parameters.length === 0) return null;
    let navodnici = true;
    for (const izraz of r) {
      let n = ogoli(izraz), lt = false;
      while (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
        const ime = n.expression.name.text;
        const [sto] = n.arguments;
        if ((ime === "replace" && sto && ts.isRegularExpressionLiteral(sto) && /<.*\/[a-z]*g[a-z]*$/.test(sto.text)) || (ime === "replaceAll" && sto && /</.test(sto.getText()))) lt ||= /&lt;/.test(n.getText());
        n = ogoli(n.expression.expression);
      }
      if (!lt) return null;
      navodnici &&= /&quot;|&#34;/.test(izraz.getText());
    }
    return { navodnici };
  }

  function oznaceno(n) {
    n = ogoli(n);
    if (ts.isStringLiteralLike(n)) return OZNAKA.test(n.text);
    if (ts.isTemplateExpression(n)) return [n.head, ...n.templateSpans.map((s) => s.literal)].some((l) => OZNAKA.test(l.text)) || n.templateSpans.some((s) => oznaceno(s.expression));
    if (ts.isBinaryExpression(n)) return oznaceno(n.left) || oznaceno(n.right);
    if (ts.isConditionalExpression(n)) return oznaceno(n.whenTrue) || oznaceno(n.whenFalse);
    if (ts.isArrayLiteralExpression(n)) return n.elements.some(oznaceno);
    return false;
  }

  /** Vanjske funkcije oko čvora, bez onih koje se odmah pozivaju (IIFE). */
  function naVrhu(n) {
    for (let o = n.parent; o; o = o.parent) {
      if (!jeFunkcija(o)) continue;
      let r = o.parent;
      while (ts.isParenthesizedExpression(r)) r = r.parent;
      if (!(ts.isCallExpression(r) && ogoli(r.expression) === o)) return false;
    }
    return true;
  }

  const sirovPodatak = (n) => (ts.isStringLiteralLike(n) && n.text !== "" && !OZNAKA.test(n.text))
    || ((ts.isArrayLiteralExpression(n) && n.elements.length > 0) || (ts.isObjectLiteralExpression(n) && n.properties.length > 0)) && !oznaceno(n);

  /** Razred izraza: smije li njegova vrijednost u HTML. `ok` su već razriješeni parametri, `put` štiti od kruga. */
  function razred(n, ok = new Map(), put = new Set()) {
    n = ogoli(n);
    const r = (x) => razred(x, ok, put);
    if (ts.isStringLiteralLike(n) || ts.isNumericLiteral(n) || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(n.kind)) return S;
    if (ts.isTemplateExpression(n)) return oznaceno(n) ? S : gore(...n.templateSpans.map((s) => r(s.expression)));
    if (ts.isBinaryExpression(n)) {
      const o = n.operatorToken.kind;
      if (o === ts.SyntaxKind.PlusToken) return oznaceno(n) ? S : gore(r(n.left), r(n.right));
      if (o === ts.SyntaxKind.BarBarToken || o === ts.SyntaxKind.QuestionQuestionToken) return gore(r(n.left), r(n.right));
      if (o === ts.SyntaxKind.AmpersandAmpersandToken || o === ts.SyntaxKind.CommaToken || o === ts.SyntaxKind.EqualsToken || o === ts.SyntaxKind.PlusEqualsToken) return r(n.right);
      return S; // aritmetika i usporedbe daju broj ili boolean
    }
    if (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n) || ts.isTypeOfExpression(n) || ts.isVoidExpression(n)) return S;
    if (ts.isConditionalExpression(n)) return gore(r(n.whenTrue), r(n.whenFalse));
    if (ts.isArrayLiteralExpression(n)) return gore(...n.elements.map((e) => r(ts.isSpreadElement(e) ? e.expression : e)));
    if (ts.isIdentifier(n)) return n.text === "undefined" ? S : vrijednost(n, ok, put);
    if (ts.isPropertyAccessExpression(n)) return n.name.text === "length" ? S : N("svojstvo objekta");
    if (ts.isElementAccessExpression(n)) {
      const o = ogoli(n.expression);
      if (ts.isArrayLiteralExpression(o)) return r(o);
      if (ts.isObjectLiteralExpression(o) && o.properties.every((x) => ts.isPropertyAssignment(x))) return gore(...o.properties.map((x) => r(x.initializer)));
      return N("element podatka");
    }
    if (ts.isCallExpression(n)) return poziv(n, ok, put);
    return P("nepoznat oblik izraza");
  }

  function poziv(n, ok, put) {
    const meta = ogoli(n.expression);
    const r = (x) => razred(x, ok, put);
    const f = funkcije(meta);
    const ime = ts.isIdentifier(meta) ? meta.text : imeSvojstva(meta);
    if (f) {
      if (f.every((x) => zastitaTijelom(x))) return E;
      return gore(...f.map((x) => {
        if (put.has(x)) return S;
        const parametri = new Map(ok);
        x.parameters.forEach((par, i) => {
          const a = n.arguments[i] ?? par.initializer;
          parametri.set(par, a ? r(a) : S);
        });
        const dalje = new Set(put).add(x);
        return gore(...povrati(x).map((izraz) => razred(izraz, parametri, dalje)));
      }));
    }
    if (ts.isIdentifier(meta)) {
      if (zastita.includes(ime) && !simbol(meta)) return E;
      if (["Number", "parseInt", "parseFloat"].includes(ime) && !simbol(meta)) return S;
      if (ime === "String" && !simbol(meta)) return n.arguments[0] ? r(n.arguments[0]) : S;
      return P(`ne znam što vraća ${ime}()`);
    }
    if (ts.isPropertyAccessExpression(meta)) {
      const o = meta.expression;
      if (zastita.includes(sazmi(meta.getText()))) return E;
      if (ts.isIdentifier(o) && o.text === "Math" && !simbol(o)) return S;
      if (BROJ.has(ime)) return S;
      if (ime === "join") return gore(r(o), ...n.arguments.map(r));
      if (ime === "map" || ime === "flatMap") {
        const [povratni] = n.arguments;
        const g = povratni && (jeFunkcija(ogoli(povratni)) ? [ogoli(povratni)] : funkcije(ogoli(povratni)));
        if (!g) return P("map bez čitljive funkcije");
        return gore(...g.flatMap((x) => povrati(x).map((izraz) => razred(izraz, ok, put))));
      }
      if (ISTI.has(ime)) return r(o);
      if (ime === "concat") return gore(r(o), ...n.arguments.map(r));
      if (ime === "replace" || ime === "replaceAll") {
        const zamjena = n.arguments[1];
        return zamjena && ts.isStringLiteralLike(zamjena) ? r(o) : P("replace s izračunatom zamjenom");
      }
      if (ime === "padStart" || ime === "padEnd") return gore(r(o), ...n.arguments.map(r));
      if (ts.isIdentifier(o) && o.text === "Object" && !simbol(o) && ["keys", "values", "entries"].includes(ime) && n.arguments[0]) return r(n.arguments[0]);
      return P(`ne znam što vraća .${ime}()`);
    }
    return P("poziv koji ne mogu pratiti");
  }

  /** Vrijednost parametra povratne funkcije map/forEach dolazi iz elemenata niza. */
  function parametarNiza(par, ok, put) {
    const f = par.parent;
    const roditelj = f.parent;
    if (!(ts.isCallExpression(roditelj) && roditelj.arguments[0] === f && ts.isPropertyAccessExpression(roditelj.expression) && ["map", "flatMap", "forEach", "filter"].includes(roditelj.expression.name.text))) return null;
    if (f.parameters.indexOf(par) > 0) return S; // redni broj
    return razred(roditelj.expression.expression, ok, put);
  }

  function vrijednost(n, ok, put) {
    const s = simbol(n);
    if (!s?.declarations?.length) return P(`${n.text} nije deklariran u skriptama zaslona`);
    return gore(...s.declarations.map((d) => {
      if (put.has(d)) return S;
      const dalje = new Set(put).add(d);
      let par = d;
      while (ts.isBindingElement(par) || ts.isArrayBindingPattern(par) || ts.isObjectBindingPattern(par)) par = par.parent;
      if (ts.isParameter(par)) {
        if (ok.has(par)) return ok.get(par);
        return parametarNiza(par, ok, dalje) ?? N(`parametar ${n.text}`);
      }
      if (ts.isBindingElement(d)) return N("podatak iz rastavljanja");
      if (!ts.isVariableDeclaration(d)) return jeFunkcija(d) ? P("funkcija kao vrijednost") : P(`ne mogu pratiti ${n.text}`);
      if (ts.isForOfStatement(d.parent.parent)) return razred(d.parent.parent.expression, ok, dalje);
      if (ts.isForInStatement(d.parent.parent) || ts.isCatchClause(d.parent)) return N("podatak iz petlje ili greške");
      const sve = [d.initializer, ...(vrijednosti.get(s) ?? [])].filter((v) => v !== undefined);
      if (sve.length === 0) return P(`${n.text} nema čitljivu vrijednost`);
      return gore(...sve.map((v) => {
        if (!v) return P("rastavljanje u postojeću varijablu");
        if (naVrhu(d) && sirovPodatak(ogoli(v))) return N(`ogledni podatak ${n.text}`);
        return razred(v, ok, dalje);
      }));
    }));
  }

  // ---- interpolacije u HTML-u ----
  const obidjeno = new Set(), parametriHtmla = new Set(), prijavljeno = new Set();
  const prijavi = (n, k) => {
    if (prijavljeno.has(n) || datoteke.find((d) => d.ime === mjestoCvora(n).datoteka).samoKontekst) return;
    prijavljeno.add(n);
    if (k.r === 1) zasticenih += 1;
    else if (k.r > 1) nalazi.push({ ...mjestoCvora(n), izraz: sazmi(n.getText(), 160), stanje: k.stanje, zasto: k.zasto });
  };

  /** Parametar funkcije koju svi samo izravno pozivaju: umjesto njega provjeravaju se argumenti svakog poziva. */
  function prekoPoziva(n) {
    if (!ts.isIdentifier(n)) return false;
    const s = simbol(n);
    const [d] = s?.declarations ?? [];
    if (!d || !ts.isParameter(d) || s.declarations.length !== 1 || d.dotDotDotToken || !ts.isIdentifier(d.name) || vrijednosti.has(s)) return false;
    const f = d.parent;
    const nositelj = ts.isFunctionDeclaration(f) ? f : ts.isVariableDeclaration(f.parent) ? f.parent : null;
    if (!nositelj?.name || !ts.isIdentifier(nositelj.name)) return false;
    const ime = checker.getSymbolAtLocation(nositelj.name);
    const spomeni = (spominje.get(ime) ?? []).filter((x) => x !== nositelj.name);
    if (ime?.declarations?.length !== 1 || spomeni.length === 0 || !spomeni.every((x) => ts.isCallExpression(x.parent) && x.parent.expression === x)) return false;
    const i = f.parameters.indexOf(d);
    if (spomeni.some((x) => x.parent.arguments.slice(0, i + 1).some(ts.isSpreadElement))) return false;
    if (parametriHtmla.has(d)) return true;
    parametriHtmla.add(d);
    for (const x of spomeni) {
      const a = x.parent.arguments[i] ?? d.initializer;
      if (a) uHtml(a, "");
    }
    return true;
  }

  function dijelovi(n) {
    const u = ogoli(n);
    if (jeZbroj(u)) { obidjeno.add(u); return [...dijelovi(u.left), ...dijelovi(u.right)]; }
    if (ts.isTemplateExpression(u)) { obidjeno.add(u); return [{ t: u.head.text }, ...u.templateSpans.flatMap((s) => [...dijelovi(s.expression), { t: s.literal.text }])]; }
    if (ts.isStringLiteralLike(u)) return [{ t: u.text }];
    return [{ n: u }];
  }

  /** Obilazi sve što iz izraza završi u HTML-u; `ispred` je doslovni tekst prije tog mjesta. */
  function uHtml(n, ispred) {
    for (const dio of dijelovi(n)) {
      if (!dio.n) { ispred += dio.t; continue; }
      const x = dio.n;
      if (ts.isConditionalExpression(x)) { uHtml(x.whenTrue, ispred); uHtml(x.whenFalse, ispred); }
      else if (ts.isBinaryExpression(x) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(x.operatorToken.kind)) { uHtml(x.left, ispred); uHtml(x.right, ispred); }
      else if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) uHtml(x.right, ispred);
      else if (ts.isArrayLiteralExpression(x)) x.elements.forEach((e) => uHtml(ts.isSpreadElement(e) ? e.expression : e, ispred));
      else {
        let k = razred(x);
        if (k.r > 1 && prekoPoziva(x)) k = S;
        if (k.r > 0) k = uOkolini(k, x, ispred);
        else if (/<(?:script|style)\b[^>]*>[^<]*$/i.test(ispred) && !ts.isNumericLiteral(x) && !ts.isStringLiteralLike(x) && !prekoPoziva(x)) k = S;
        prijavi(x, k);
      }
      ispred += "x";
    }
  }

  function uOkolini(k, x, ispred) {
    const unutar = ispred.lastIndexOf("<") > ispred.lastIndexOf(">") ? ispred.slice(ispred.lastIndexOf("<")) : "";
    if (/<(?:script|style)\b[^>]*>[^<]*$/i.test(ispred)) return P("unutar <script> ili <style>; zaštita HTML-a ne vrijedi");
    if (k.r !== 1) return k;
    if (/\son\w+\s*=\s*(?:"[^"]*|'[^']*)$/i.test(unutar)) return P("unutar on…=; zaštita HTML-a ne vrijedi");
    if (/\s(?:href|src|action|formaction|xlink:href)\s*=\s*["']?$/i.test(unutar)) return P("početak URL-a; zaštita ne brani javascript:");
    if (/=\s*$/.test(unutar)) return P("atribut bez navodnika");
    if (/=\s*(?:"[^"]*|'[^']*)$/.test(unutar) && ts.isCallExpression(x) && funkcije(ogoli(x.expression))?.some((f) => zastitaTijelom(f)?.navodnici === false)) return P("zaštita ne mijenja navodnike, a vrijednost je u atributu");
    return k;
  }

  // Redom od vanjskog prema unutarnjem: svaki zbroj ili predložak s oznakama i svaki ulaz u HTML.
  for (const sf of izvori) obidji(sf, (n) => {
    if ((jeZbroj(n) || ts.isTemplateExpression(n)) && !obidjeno.has(n) && oznaceno(n)) uHtml(n, "");
    if (ts.isBinaryExpression(n) && [ts.SyntaxKind.EqualsToken, ts.SyntaxKind.PlusEqualsToken].includes(n.operatorToken.kind) && PRIMA_HTML.has(imeSvojstva(n.left))) uHtml(n.right, "");
    if (ts.isCallExpression(n)) {
      const ime = imeSvojstva(n.expression);
      if (ime && Object.hasOwn(PRIMA_HTML_POZIV, ime) && (!ime.startsWith("write") || n.expression.expression.getText() === "document")) {
        const a = n.arguments[PRIMA_HTML_POZIV[ime]];
        if (a) uHtml(a, "");
      }
    }
  });

  // Kontekst služi samo za razrješavanje imena; njegova mjesta i nalazi pripadaju drugom zaslonu.
  popisiMjesta(izvori, datoteke, { zabiljezi, simbol, obidji, mjesta });
  for (const [i, sf] of izvori.entries()) for (const d of p.getSyntacticDiagnostics(sf)) {
    nalazi.push({ datoteka: datoteke[i].ime, redak: sf.getLineAndCharacterOfPosition(d.start).line + 1, izraz: "(greška parsera)", stanje: "provjeri", zasto: ts.flattenDiagnosticMessageText(d.messageText, " ") });
  }
  const red = (a, b) => a.datoteka.localeCompare(b.datoteka, "en") || a.redak - b.redak;
  const tudje = new Set(datoteke.filter((d) => d.samoKontekst).map((d) => d.ime));
  const nasi = (x) => !tudje.has(x.datoteka);
  return { mjesta: mjesta.filter(nasi).sort(red), nalazi: nalazi.filter(nasi).sort(red), zasticenih };
}

const U_OZNACI = [["on…= u oznaci", /(?:^|[\s"'/])on[a-z]+\s*=/g], ["style= u oznaci", /(?:^|[\s"'])style\s*=/g]];
const GLOBALNI_OBJEKTI = new Set(["document", "window", "self", "globalThis", "document.body", "document.documentElement"]);

function popisiMjesta(izvori, datoteke, { zabiljezi, simbol, obidji, mjesta }) {
  for (const [i, sf] of izvori.entries()) {
    // HTML: atributi izvan skripti.
    if (datoteke[i].ime.endsWith(".html")) datoteke[i].tekst.replace(/<script\b[\s\S]*?<\/script>/gi, (s) => s.replace(/[^\n]/g, " ")).split("\n").forEach((red, br) => {
      for (const [vrsta, izraz] of U_OZNACI) for (const m of red.matchAll(izraz)) mjesta.push({ vrsta, datoteka: datoteke[i].ime, redak: br + 1, isjecak: sazmi(red.slice(m.index)) });
    });
    const modul = Boolean(sf.externalModuleIndicator);
    obidji(sf, (n) => {
      if (ts.isStringLiteralLike(n) || n.kind === ts.SyntaxKind.TemplateHead || n.kind === ts.SyntaxKind.TemplateMiddle || n.kind === ts.SyntaxKind.TemplateTail) {
        for (const [vrsta, izraz] of U_OZNACI) for (const m of n.text.matchAll(izraz)) zabiljezi(vrsta, n, n.text.slice(m.index));
      }
      const svojstvo = imeSvojstva(n);
      if (svojstvo === "innerHTML" || svojstvo === "outerHTML" || svojstvo === "srcdoc") zabiljezi(svojstvo, n);
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        const lijevo = n.left;
        const ime = imeSvojstva(lijevo);
        if (ime === "href" || ime === "src") zabiljezi("URL (href, src)", lijevo);
        if (ime && GLOBALNI_OBJEKTI.has(lijevo.expression?.getText())) {
          if (/^on[a-z]+$/.test(ime)) zabiljezi("osluškivač na document/window", lijevo);
          else if (["window", "self", "globalThis"].includes(lijevo.expression.getText())) zabiljezi("globalna varijabla", lijevo);
        }
        if (ts.isIdentifier(lijevo) && !simbol(lijevo)) zabiljezi("globalna varijabla", lijevo);
      }
      if (ts.isIdentifier(n) && (n.text === "localStorage" || n.text === "sessionStorage")) zabiljezi(n.text, n);
      if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
        const meta = ogoli(n.expression);
        const ime = ts.isIdentifier(meta) ? meta.text : imeSvojstva(meta);
        const na = ts.isPropertyAccessExpression(meta) ? meta.expression.getText() : null;
        const goli = na === null || GLOBALNI_OBJEKTI.has(na);
        if (ime === "insertAdjacentHTML") zabiljezi("insertAdjacentHTML", meta, n.getText());
        if (ime === "createContextualFragment" || ime === "setHTMLUnsafe" || ime === "parseFromString") zabiljezi("HTML iz teksta", meta, n.getText());
        if ((ime === "write" || ime === "writeln") && na === "document") zabiljezi("document.write", meta, n.getText());
        if (ime === "setAttribute" && n.arguments?.[0] && ts.isStringLiteralLike(n.arguments[0]) && /^(?:on\w+|style|href|src|srcdoc)$/.test(n.arguments[0].text)) zabiljezi("setAttribute (on…, style, href, src)", meta, n.getText());
        if (goli && (ime === "fetch" || ime === "XMLHttpRequest" || ime === "WebSocket" || ime === "EventSource") || ime === "sendBeacon") zabiljezi("fetch i mreža", meta, n.getText());
        if (goli && (ime === "eval" || ime === "Function")) zabiljezi("eval", meta, n.getText());
        if (goli && (ime === "setTimeout" || ime === "setInterval")) zabiljezi("setTimeout i setInterval", meta, n.getText());
        if (ime === "addEventListener" && goli) zabiljezi("osluškivač na document/window", meta, n.getText());
      }
      if (!modul && (ts.isVariableStatement(n) && n.parent === sf)) for (const d of n.declarationList.declarations) zabiljezi("globalna varijabla", d, d.getText());
      if (!modul && (ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.parent === sf && n.name) zabiljezi("globalna varijabla", n.name, n.getText());
    });
  }
}
