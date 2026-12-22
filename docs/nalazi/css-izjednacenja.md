# CSS izjednačenja: stanje, zamke i mjerenje izgleda

Izjednačenje: dva pravila iz dvaju CSS modula imaju jednaku težinu i istom elementu daju različitu vrijednost istog svojstva. Tada izgled ovisi o redoslijedu izgrađenih datoteka, a njega može promijeniti svaki novi uvoz.

## Što grana donosi

- `packages/app/e2e/css-ties/`: `scan.ts` (čitač u pregledniku), `check.ts` (`noNewTies`), `known.ts` (postojeći popis, smije se samo skraćivati), `scan.spec.ts` (testovi čitača). Provjera se pokreće na svakom zaslonu u `e2e/a11y/screens.spec.ts`.
- Izjednačenja izvan uređivača i `teacher/n06` riješena su udvajanjem klase pravila koje već pobjeđuje, pa izgled ostaje isti.

## Što nedostaje

- Iz `known.ts` maknuti tri retka za `packages/ui` kad uđe grana Design Studija i tri retka kad uđe `claude/arh-e6-izravno-uredivanje`. Ostali su u uređivaču i `teacher/n06` i čekaju njihove vlasnike.
- Nakon tih spajanja ponoviti mjerenje svih 87 zaslona. Zadnje puno mjerenje (2.262.712 usporedbi, prema mainu `3f16fd31`) nema nijedne razlike. Noviji main nije spojen ni mjeren.

## Zamke

- Udvajanje klase može nadjačati i sljedeće teže pravilo: `:hover`, `[data-dense]`, `html[data-look="..."]`. Zato alat mjeri i stanje „on” (uključeni hover, fokus i pritisak). Izglede `data-look` ne mjeri: njih provjeri čitanjem CSS-a.
- Čitač izjednačuje logička i fizička svojstva (`padding-block-start` i `padding-top`); bez toga prijavljuje lažna i propušta prava izjednačenja.
- `MobileReview.module.css` i 44 px: na telefonu za `summary` u `RevisionSection` pobjeđuje 44 px, a za polja u banci komentara (`bank.module.css`, `.surface`) pobjeđuje 24 px. Grana čuva oba ishoda. Je li za polja u banci bilo namjera 44 px, odlučuje vlasnik zaslona.
- Udvojeni razred ondje je pretežak: `.review.review textarea` izjednači se s `.panel :is(.composer, .replyForm) :is(input, textarea, select)`. Zato piše `html .review textarea`, što je teže samo za jedan element.
- Isto pravilo ima i `.review button` (u oba modula). Na izmjerenim zaslonima se ne sudara, pa nije mijenjano.
- Pravilo na telefonu (400 px) često ima drugu težinu od istog pravila na računalu.
- Mjeri samo izgrađenu aplikaciju; `next dev` ima drugi redoslijed stilova.

## Kako se mjeri izgled 87 zaslona

Alat zapisuje sve izračunate stilove svakog elementa na 1440, 1250, 1050 i 400 px, u objema temama, i uspoređuje dva stabla. Nije dio CI-ja, zato je ovdje, a ne među testovima.

1. Napravi dva radna stabla: „prije” (main) i „poslije” (grana). U svakom u `packages/app/playwright.config.ts` privremeno upiši drugi `port` (npr. 5391 i 5291). Tu izmjenu ne commitaj.
2. U oba stabla spremi prvu skriptu kao `packages/app/e2e/css-ties/izgled.spec.ts` (ne commitaj). Izvan repoa spremi `pw.config.cjs` i `izgled.py`. `pw.config.cjs` treba samo ako Playwright ne nalazi svoj Chromium.
3. U svakom stablu: `INSTITUTION_SERVER_URL=http://127.0.0.1:9 pnpm run build`.
4. U `packages/app` svakog stabla, s praznom izlaznom mapom:

```sh
export E2E_SKIP_BUILD=1 INSTITUTION_SERVER_URL=http://127.0.0.1:9
mkdir -p "$IZLAZ"
TREE=<korijen stabla> OUT=<mapa za rezultate> IZGLED="$IZLAZ" \
  npx playwright test -c <put>/pw.config.cjs --workers=3 --trace off e2e/css-ties/izgled
```

5. `python3 izgled.py <mapa prije> <mapa poslije>`. Ispravan rezultat je samo zadnji redak (`screens 87 ...`). Redak `##` je razlika u stilu, `DOM` znači da zasloni nemaju iste elemente, a `missing` da zaslon nije snimljen.

Dio zaslona mjeri se dodatkom `-g "izjava|korisnici"`. Usporedba svih 87 traje više od dvije minute, pa je pusti u pozadini.

### izgled.spec.ts

```ts
import { test } from "@playwright/test";
import fs from "node:fs"; import zlib from "node:zlib";
import { otvori } from "../viz/otvori";
import { SCREENS } from "../a11y/screens";
import { setTheme, settle } from "../a11y/check";
const OUT = process.env.IZGLED!;
test.setTimeout(600_000);
SCREENS.forEach((s, i) => test(`i ${s.name}`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await otvori(page, s, "puno");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { const st = new CSSStyleSheet(); st.replaceSync("*,*::before,*::after{transition:none!important;animation:none!important;caret-color:auto!important}"); document.adoptedStyleSheets = [...document.adoptedStyleSheets, st]; });
  const out: any = { name: s.name };
  for (const state of ["rest", "on"]) {
    if (state === "on") await page.evaluate(() => {
      const walk = (l: CSSRuleList) => { for (const r of l) { if (r instanceof CSSStyleRule) { const t = r.selectorText.replace(/:(hover|active|focus-visible|focus-within|focus)(?![\w-])/g, ":not(.x--x)"); if (t !== r.selectorText) r.selectorText = t; } else if ("cssRules" in r) walk((r as any).cssRules); } };
      for (const x of document.styleSheets) walk(x.cssRules);
    });
    for (const width of [1440, 1250, 1050, 400]) { await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(150); await settle(page);
     for (const theme of ["dark", "light"] as const) { await setTheme(page, theme);
      out[state + width + theme] = await page.evaluate(() => { const dict = new Map<string, number>(); const rows: any[] = [];
        for (const el of document.querySelectorAll("body, body *")) { if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) continue; const id: number[] = [];
          for (const p of [undefined, "::before", "::after", "::placeholder", "::marker"]) { if (p === "::placeholder" && !/^(INPUT|TEXTAREA)$/.test(el.tagName) || p === "::marker" && el.tagName !== "LI" && el.tagName !== "SUMMARY") continue; const c = getComputedStyle(el, p); let t = ""; if (p?.length! < 9 && c.content === "none") { id.push(-1); continue; } for (const k of c) if (!k.startsWith("--")) t += `${k}:${c.getPropertyValue(k)};`; if (!dict.has(t)) dict.set(t, dict.size); id.push(dict.get(t)!); }
          rows.push([el.tagName + "." + [...el.classList].map((c) => c.replace(/^[\w-]{6,8}?_(?=[_A-Za-z])/, "")).join("."), id]); }
        return { rows, dict: [...dict.keys()] }; }); }}
  }
  fs.writeFileSync(`${OUT}/${String(i).padStart(2, "0")}.json.gz`, zlib.gzipSync(JSON.stringify(out)));
}));
```

### pw.config.cjs

```js
// local run only: the tree's own config on the container's Chromium
const path = require("node:path");
const app = path.join(process.env.TREE, "packages/app");
const mod = require(path.join(app, "playwright.config.ts"));
const base = mod.default ?? mod;
const exe = { executablePath: "/opt/pw-browsers/chromium" };
module.exports = { ...base, testDir: app, outputDir: path.join(process.env.OUT, "test-results"),
  use: { ...base.use, trace: "off", launchOptions: exe },
  webServer: { ...base.webServer, cwd: app },
  projects: base.projects.map((p) => ({ ...p, use: { ...p.use, launchOptions: exe } })) };
```

### izgled.py

```python
import gzip,json,sys,glob,os,collections,re
def load(p): return json.loads(re.sub(r'127\.0\.0\.1:\d+|localhost:\d+','HOST',gzip.open(p,'rt').read()))
a,b=sys.argv[1:3]; n=0; tot=0
for f in sorted(glob.glob(a+"/*.gz")):
    g=b+"/"+os.path.basename(f)
    if not os.path.exists(g): print("missing",g); continue
    x=load(f); y=load(g); n+=1
    for st in x.keys()-{"name"}:
        X,Y=x[st],y[st]
        if [r[0] for r in X["rows"]]!=[r[0] for r in Y["rows"]]: print("DOM",x["name"],st,len(X["rows"]),len(Y["rows"])); continue
        d=collections.Counter()
        for p,q in zip(X["rows"],Y["rows"]):
            for k,(i,j) in enumerate(zip(p[1],q[1])):
                tot+=1; s="content:none" if i<0 else X["dict"][i]; t="content:none" if j<0 else Y["dict"][j]
                if s!=t:
                    s=dict(z.split(":",1) for z in s.split(";") if ":" in z);t=dict(z.split(":",1) for z in t.split(";") if ":" in z)
                    for z in s:
                        if s[z]!=t.get(z): d[(p[0][:50],k,z,s[z][:40],str(t.get(z))[:40])]+=1
        if d: print("##",x["name"],st,sum(d.values())); [print("   ",k,v) for k,v in list(d.items())]
print("screens",n,"style comparisons",tot)
```
