// CI-BRZ-LOKALNO-E2E: scripts/e2e-povezano.mjs picks the app e2e specs of the
// pages a branch touched. The selection is pure: changed files and the reach
// of each (pages, layouts, specs) in, specs and screens tests out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDeleted,
  entriesReaching,
  cssImportsOf,
  estimate,
  hubsOf,
  joinedOf,
  literalsOf,
  pathConstsOf,
  publicFilesOf,
  matchScore,
  movedLiterals,
  movesOf,
  nearPages,
  routeOf,
  routesOfLiteral,
  screenLines,
  screenPathsOf,
  screensOf,
  select,
} from '../../scripts/e2e-povezano.mjs';

const P = (r) => `packages/app/app/(host)/${r}page.tsx`;
const pages = new Map(
  [P(''), P('kontakt/'), P('nastavnik/rad/[id]/'), P('nastavnik/rad/novi/'), P('[...path]/')].map((p) => [p, routeOf(p)]),
);
const ROOT_LAYOUT = 'packages/app/app/layout.tsx';
const SPEC_A = 'packages/app/e2e/kontakt.spec.ts';
const SPEC_B = 'packages/app/e2e/rad.spec.ts';
const SCREENS = 'packages/app/e2e/a11y/screens.spec.ts';
const specs = new Map([
  [SPEC_A, ['/kontakt']],
  [SPEC_B, ['/nastavnik/rad/\u0000']],
  [SCREENS, []],
]);
const screens = [
  { name: 'Kontakt', path: '/aplikacija/kontakt' },
  { name: 'Rad', path: '/aplikacija/nastavnik/rad/r-1' },
];

test('routeOf drops route groups and the file name', () => {
  assert.deepEqual(routeOf(P('nastavnik/rad/[id]/')), ['nastavnik', 'rad', '[id]']);
  assert.deepEqual(routeOf(P('')), []);
});

test('literalsOf keeps paths without base, query and hash; ${} is a placeholder', () => {
  const l = literalsOf('goto("/aplikacija/kontakt?x=1"); goto(`/aplikacija/nastavnik/rad/${id}#a`); x("/"); y("nije")');
  assert.deepEqual(l.sort(), ['/', '/kontakt', '/nastavnik/rad/\u0000'].sort());
});

test('a static route wins over a dynamic one, a dynamic one over a catch-all', () => {
  assert.deepEqual(routesOfLiteral('/nastavnik/rad/novi', [...pages]), [P('nastavnik/rad/novi/')]);
  assert.deepEqual(routesOfLiteral('/nastavnik/rad/r-7', [...pages]), [P('nastavnik/rad/[id]/')]);
  assert.deepEqual(routesOfLiteral('/nema/takve', [...pages]), [P('[...path]/')]);
  assert.equal(matchScore(['kontakt'], '/kontakt/visak'), null);
});

test('entriesReaching walks imports backwards to the entries', () => {
  const edges = new Map([
    [P('kontakt/'), ['a.ts']],
    ['a.ts', ['b.ts']],
    [SPEC_A, ['fixture.ts']],
  ]);
  const hit = entriesReaching(['b.ts', 'fixture.ts', 'samo.ts'], edges, (f) => f.endsWith('page.tsx') || f.endsWith('.spec.ts'));
  assert.deepEqual(hit.get('b.ts'), [P('kontakt/')]);
  assert.deepEqual(hit.get('fixture.ts'), [SPEC_A]);
  assert.equal(hit.has('samo.ts'), false);
});

test('hubsOf finds the files more than half of the pages import', () => {
  const pg = [P('a/'), P('b/'), P('c/')];
  const edges = new Map([
    [P('a/'), ['routes.ts', 'a.tsx']],
    [P('b/'), ['routes.ts']],
    [P('c/'), ['x.ts']],
    ['routes.ts', ['texts.ts']],
    ['x.ts', ['texts.ts']],
  ]);
  assert.deepEqual([...hubsOf(pg, edges)].sort(), ['routes.ts', 'texts.ts']);
});

test('entriesReaching stops at a hub; a change behind it alone stands for the root layout', () => {
  const edges = new Map([
    [P('kontakt/'), ['routes.ts', 'kontakt.tsx']],
    [P('nastavnik/rad/[id]/'), ['routes.ts']],
    ['routes.ts', ['texts.ts']],
    ['kontakt.tsx', ['texts.ts']],
  ]);
  const isEntry = (f) => f.endsWith('page.tsx');
  const hit = entriesReaching(['texts.ts', 'routes.ts'], edges, isEntry, (f) => f === 'routes.ts', ROOT_LAYOUT);
  // texts.ts: its own page by kontakt.tsx, and the root layout for the way through the hub.
  assert.deepEqual(hit.get('texts.ts').sort(), [P('kontakt/'), ROOT_LAYOUT].sort());
  // The changed hub itself is walked through.
  assert.deepEqual(hit.get('routes.ts').sort(), [P('kontakt/'), P('nastavnik/rad/[id]/')].sort());
});

test('a file of one page selects the specs and screens tests of that route only', () => {
  const sel = select({ changed: ['kontakt.tsx'], reach: new Map([['kontakt.tsx', [P('kontakt/')]]]), pages, specs, screens });
  assert.deepEqual(sel.specs, []);
  assert.deepEqual(sel.byRoute, [SPEC_A]);
  assert.deepEqual(sel.screens, ['Kontakt']);
  assert.deepEqual(sel.every, []);
});

test('the specs of a page close to the change are in the first tier', () => {
  const edges = new Map([
    [P('kontakt/'), ['KontaktHost.tsx']],
    ['KontaktHost.tsx', ['Form.tsx']],
    ['Form.tsx', ['field.ts']],
    ['field.ts', ['deep.ts']],
  ]);
  assert.deepEqual([...nearPages(['Form.tsx'], edges, [P('kontakt/')])], [P('kontakt/')]);
  assert.deepEqual([...nearPages(['deep.ts'], edges, [P('kontakt/')])], []);
  assert.deepEqual([...nearPages(['Form.tsx'], edges, [P('kontakt/')], new Set(['KontaktHost.tsx']))], []);
  const reach = new Map([['Form.tsx', [P('kontakt/')]]]);
  const sel = select({ changed: ['Form.tsx'], reach, pages, specs, screens, near: new Set([P('kontakt/')]) });
  assert.deepEqual(sel.specs, [SPEC_A]);
  assert.deepEqual(sel.byRoute, []);
});

test('a template literal path selects the dynamic route it opens', () => {
  const sel = select({ changed: ['rad.tsx'], reach: new Map([['rad.tsx', [P('nastavnik/rad/[id]/')]]]), pages, specs, screens });
  assert.deepEqual(sel.byRoute, [SPEC_B]);
  assert.deepEqual(sel.screens, ['Rad']);
});

test('a file also in the root layout stays with its pages, and is reported as shared', () => {
  const sel = select({ changed: ['t.ts'], reach: new Map([['t.ts', [ROOT_LAYOUT, P('kontakt/')]]]), pages, specs, screens });
  assert.deepEqual(sel.every, []);
  assert.deepEqual(sel.shared, ['t.ts']);
  assert.deepEqual(sel.byRoute, [SPEC_A]);
});

test('the shell (root layout only), most pages or the build setup touch every page', () => {
  const reach = new Map([
    ['shell.ts', [ROOT_LAYOUT]],
    ['ui.ts', [P(''), P('kontakt/'), P('nastavnik/rad/[id]/')]],
  ]);
  const sel = select({ changed: ['shell.ts', 'ui.ts', 'pnpm-lock.yaml'], reach, pages, specs, screens });
  assert.deepEqual(sel.every, ['pnpm-lock.yaml', 'shell.ts', 'ui.ts']);
});

test('a changed spec is in the first tier, not again in the second; a file nothing reaches is listed, not run', () => {
  const sel = select({ changed: [SPEC_B, 'docs/x.md', 'rad.tsx'], reach: new Map([['rad.tsx', [P('nastavnik/rad/[id]/')]]]), pages, specs, screens });
  assert.deepEqual(sel.specs, [SPEC_B]);
  assert.deepEqual(sel.byRoute, []);
  assert.deepEqual(sel.loose, ['docs/x.md']);
});

test('a changed screens list runs every screens test', () => {
  const sel = select({ changed: ['packages/app/e2e/a11y/screens.ts'], reach: new Map(), pages, specs, screens });
  assert.equal(sel.screens, 'all');
});

test('screenLines lists the tests of the chosen screens and refuses a title Playwright would split', () => {
  const titles = ['Kontakt: axe A/AA', 'Rad: axe A/AA'];
  assert.deepEqual(screenLines(titles, ['Rad']), ['e2e/a11y/screens.spec.ts › Rad: axe A/AA']);
  assert.throws(() => screenLines(['Rad: a > b'], ['Rad']), /cannot be listed/);
  // Screen names hold ": " themselves: the whole name is the prefix, not the text up to the first ": ".
  const named = ['nastavnik: Merlin: axe A/AA', 'nastavnik: Merlin dnevnik: axe A/AA', 'nastavnik: axe A/AA'];
  assert.deepEqual(screenLines(named, ['nastavnik: Merlin']), ['e2e/a11y/screens.spec.ts › nastavnik: Merlin: axe A/AA']);
  // A screen with no test is an error, not an empty run.
  assert.throws(() => screenLines(named, ['student: nema']), /no screens test/);
});

test('screensOf reads name and path of screens.ts entries', () => {
  const src = '{ name: "Kontakt", path: "/aplikacija/kontakt", role: "student" },\n{ name: "Rad", path: `/aplikacija/nastavnik/rad/${ID}` }';
  assert.deepEqual(screensOf(src), [
    { name: 'Kontakt', path: '/aplikacija/kontakt' },
    { name: 'Rad', path: '/aplikacija/nastavnik/rad/${ID}' },
  ]);
});

test('estimate uses the timing table, the median for unknown files and a share of the screens spec', () => {
  const t = { 'e2e/a.spec.ts': 10000, 'e2e/b.spec.ts': 30000, 'e2e/a11y/screens.spec.ts': 100000 };
  assert.equal(estimate(['e2e/a.spec.ts', 'e2e/novi.spec.ts'], 0.5, t), 10 + 30 + 50);
});

test('a changed e2e helper the screens spec imports runs the whole screens spec', () => {
  const helper = 'packages/app/e2e/a11y/check.ts';
  const sel = select({ changed: [helper], reach: new Map([[helper, [SCREENS, SPEC_A]]]), pages, specs, screens });
  assert.equal(sel.screens, 'all');
  assert.deepEqual(sel.specs, [SPEC_A]);
});

test('movesOf reads the address table with its constants; movedLiterals follows an old address to its new one', () => {
  const source = [
    'export const STUDENT_HOME = "/student/moji-zadaci";',
    'export const ADDRESS_MOVES = [',
    '  { from: "/zadaci", to: STUDENT_HOME },',
    '  { from: "/rad/[assignmentId]", to: "/student/radni-prostor/[assignmentId]" },',
    '  { from: "/fakultet/[institution]/zadaci", to: `/fakultet/[institution]${STUDENT_HOME}` },',
    '];',
    'export const SHARED_MOVES = [',
    '  { from: "/zadatak/[id]", to: { student: "/student/zadatak/[id]", teacher: "/nastavnik/zadatak/[id]" } },',
    '];',
  ].join('\n');
  const moves = movesOf(source);
  assert.equal(moves.length, 4);
  assert.deepEqual(movedLiterals('/rad/\u0000', moves), ['/student/radni-prostor/\u0000']);
  assert.deepEqual(movedLiterals('/fakultet/ffzg/zadaci', moves), ['/fakultet/ffzg/student/moji-zadaci']);
  assert.deepEqual(movedLiterals('/zadatak/z1', moves), ['/student/zadatak/z1', '/nastavnik/zadatak/z1']);
  assert.deepEqual(movedLiterals('/rad/\u0000/nepoznato', moves), ['/rad/\u0000/nepoznato']);
});

test('cssImportsOf lists the @import of a stylesheet, quoted or url(), not in comments', () => {
  const css = '/* @import "./stari.css"; */\n@import "./globals.css";\n@import url(\'../styles/raspored.css\');\n@import url(./treci.css);\n.a { color: red; }';
  assert.deepEqual(cssImportsOf(css), ['./globals.css', '../styles/raspored.css', './treci.css']);
});

test('screenPathsOf names the routes of the screens a spec takes from screens.ts by name', () => {
  const screens = [
    { name: 'student: rad', path: '/student/radni-prostor/${A}' },
    { name: 'nastavnik: rad studenta', path: '/nastavnik/rad/${A}' },
  ];
  const spec = [
    'const work = SCREENS.find(({ name }) => name === "student: rad")!;',
    'const V4 = `/aplikacija${SCREENS.find(({ name }) => name === "nastavnik: rad studenta")!.path}`;',
    'await page.goto(`/aplikacija${work.path}`);',
    'SCREENS.find((s) => s.name === "nema takvog");',
  ].join('\n');
  const paths = screenPathsOf(spec, screens);
  assert.deepEqual(paths, ['/student/radni-prostor/\u0000', '/nastavnik/rad/\u0000']);
  const route = ['student', 'radni-prostor', '[assignmentId]'];
  assert.ok(paths.some((l) => matchScore(route, l) !== null), 'the screen path reaches the route');
});

test('literalsOf keeps a template literal whose ${...} holds quotes, spaces or braces', () => {
  const src = [
    'await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${COURSE}/grupe/${encodeURIComponent("Grupa A")}`);',
    'const u = `/x/${f({ a: 1 }, `/n/${b}`)}/y`; // it\'s a comment with a ` in it',
    'const q = "/s";',
  ].join('\n');
  assert.deepEqual(literalsOf(src), ['/nastavnik/moji-kolegiji/\u0000/grupe/\u0000', '/x/\u0000/y', '/s']);
  const route = ['nastavnik', 'moji-kolegiji', '[courseId]', 'grupe', '[grupa]'];
  assert.notEqual(matchScore(route, literalsOf(src)[0]), null);
});

test('a template that starts with a path constant of the file keeps that path', () => {
  const src = 'const ID = "x";\nconst PATH = `/aplikacija/student/radni-prostor/${ID}`;\nawait page.goto(`${PATH}/kako-vidi-nastavnik`);';
  assert.equal(pathConstsOf(src).get('PATH'), '/aplikacija/student/radni-prostor/\u0000');
  assert.ok(literalsOf(src).includes('/student/radni-prostor/\u0000/kako-vidi-nastavnik'));
  // An interpolation that is no path constant is still one placeholder.
  assert.deepEqual(literalsOf('page.goto(`${base}/kontakt`); page.goto(`/rad/${id}`)'), ['/rad/\u0000']);
});

test('a changed runtime asset selects the specs that fetch it or name its file', () => {
  assert.deepEqual(publicFilesOf('// the shell worker (public/sw.js) and public/offline.html; not mypublic/x.js'), ['/sw.js', '/offline.html']);
  const assets = new Map([
    ['packages/app/e2e/offline.spec.ts', ['/sw.js', '/offline.html']],
    ['packages/app/e2e/rjecnik.spec.ts', ['/dictionaries']],
    ['packages/app/e2e/ostalo.spec.ts', ['/kontakt']],
  ]);
  const run = (f) => select({ changed: [f], reach: new Map(), pages, specs: assets, screens });
  assert.deepEqual(run('packages/app/public/sw.js').specs, ['packages/app/e2e/offline.spec.ts']);
  assert.deepEqual(run('packages/app/public/dictionaries/hr.dic').specs, ['packages/app/e2e/rjecnik.spec.ts']);
  const none = run('packages/app/public/favicon.svg');
  assert.deepEqual(none.specs, []);
  assert.deepEqual(none.loose, ['packages/app/public/favicon.svg']);
});

test('a deleted page still selects the specs that open its route; a deleted nested layout its routes', () => {
  const gone = P('student/moji-radovi/');
  const layout = 'packages/app/app/(host)/nastavnik/layout.tsx';
  const all = new Map(pages);
  const reach = new Map();
  addDeleted([gone, layout, 'packages/app/src/old.ts', 'packages/app/app/(host)/student/moji-radovi/Card.tsx'], all, reach);
  assert.deepEqual(all.get(gone), ['student', 'moji-radovi']);
  assert.deepEqual([...reach.keys()].sort(), [layout, gone].sort());
  const opened = new Map([
    ['packages/app/e2e/student-other.spec.ts', ['/student/moji-radovi']],
    ['packages/app/e2e/nastavnik.spec.ts', ['/nastavnik/rad/novi']],
    ['packages/app/e2e/ostalo.spec.ts', ['/kontakt']],
  ]);
  const run = (f) => select({ changed: [f], reach, pages: all, specs: opened, screens });
  assert.deepEqual(run(gone).byRoute, ['packages/app/e2e/student-other.spec.ts']);
  assert.deepEqual(run(gone).loose, []);
  assert.deepEqual(run(layout).byRoute, ['packages/app/e2e/nastavnik.spec.ts']);
});

test('a workspace package manifest or tsconfig touches every page', () => {
  for (const f of ['packages/ui/package.json', 'packages/ui/tsconfig.json', 'packages/editor-core/tsconfig.build.json', 'tsconfig.base.json']) {
    const sel = select({ changed: [f], reach: new Map(), pages, specs, screens });
    assert.deepEqual(sel.every, [f], f);
  }
  const src = select({ changed: ['packages/ui/src/package.json'], reach: new Map(), pages, specs, screens });
  assert.deepEqual(src.every, []);
});

test('a template that starts with an origin keeps the path after it', () => {
  const text = 'await page.goto(`${origin}/aplikacija/student/radni-prostor/${T1}`);\n'
    + 'await page.goto(`${baseURL}/kontakt?x=1`);\nawait page.goto(baseURL + "/nastavnik");\nconst u = `${other}/ne`;';
  assert.deepEqual(literalsOf(text).sort(), ['/kontakt', '/nastavnik', '/student/radni-prostor/\u0000'].sort());
});

test('a changed spec the config does not run (deleted, or a reference-report command) is not selected', () => {
  const gone = 'packages/app/e2e/obrisano.spec.ts';
  const report = 'packages/app/e2e/reference-report/capture.spec.ts';
  const sel = select({ changed: [gone, report], reach: new Map(), pages, specs, screens });
  assert.deepEqual(sel.specs, []);
});

test('a path built by concatenation is read as the template it stands for', () => {
  assert.equal(joinedOf('goto("/a/" + courseId + "/b")'), 'goto(`/a/${courseId}/b`)');
  assert.deepEqual(literalsOf('page.goto("/aplikacija/nastavnik/moji-kolegiji/" + courseId + "/kako-se-polaze")'),
    ['/nastavnik/moji-kolegiji/\u0000/kako-se-polaze']);
  assert.deepEqual(literalsOf("go('/rad/' + ids.first())"), ['/rad/\u0000']);
  // Arithmetic on non-path strings is left alone.
  assert.deepEqual(literalsOf('const n = "a" + b;'), []);
});
