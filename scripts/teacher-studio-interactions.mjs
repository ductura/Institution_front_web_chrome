// Run against a local build and the unmodified teacher dist from the Studio 60 archive.
// node scripts/teacher-studio-interactions.mjs /path/to/Nastavnik/dist http://127.0.0.1:9342
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const { chromium } = createRequire(new URL("../packages/app/package.json", import.meta.url))("@playwright/test");
const reference = resolve(process.argv[2]);
const origin = new URL(process.argv[3]);
assert(["localhost", "127.0.0.1"].includes(origin.hostname));
const prefix = "/aplikacija/studio60/";
const out = resolve("viz-out/teacher-studio");
mkdirSync(out, { recursive: true });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const cases = {
  alternatives: ["df-diff", "df-whole"],
  promises: ["df-only-open", "df-ask"],
  bilingual: ["df-glossary"],
  shelf: ["df-jump"],
  journal: ["sc-add"],
  map: ["rg-filter", "rg-select", "rg-defense"],
  tags: ["#rg-chapter", "rg-clear", "rg-locate"],
  hypotheses: ["rg-compare", "summary", "rg-view"],
  arrange: ["moveDown", "offerOrder"],
  audit: ["ev-open-term"],
  impact: ["lit-mute", "lit-link-add"],
  calculations: ["sc-cell", "ev-evidence"],
  matrix: ["lit-row-add"],
  debate: ["lit-rel-add"],
  citation: ["summary", "lit-cite-edit"],
  reproduce: ["sc-begin"],
  charts: ["sc-style", "sc-cell"],
  pdf: ["src-prev", "src-new", "src-draw"],
  split: ["src-sync", "src-swap", {"src-search":"mlad"}, "src-search"],
  values: ["ev-cell", "ev-evidence"],
  evidence: ["ev-cell", "ev-audit"],
  glossary: ["ev-new", "ev-save-term", {"ev-term":"Sudjelovanje","ev-def":"Uključivanje u aktivnosti zajednice."}, "ev-save-term", "ev-remove-term", "ev-delete-term"],
  indexes: ["src-edit"],
  understanding: [{"mn-meaning":"Usporedba skupina ispitanika."},"mn-meaning-confirm"],
  method: ["mn-parts", "mn-parts-cancel", {"mn-review":"Obrazložen je odabir uzorka."}, "mn-method-save"],
  lenses: ["mn-lens-go", {"mn-lens-text":"Provjeriti navode o uzorku."}, "mn-lens-save"],
  advice: ["mn-advice-new", {"mn-topic":"Usporedba","mn-opt-a":"Opiši uzorak.","mn-opt-b":"Dodaj tablicu."}, "mn-advice-create", "mn-role"],
  agreements: ["mn-new-proposal"],
  groupGuide: ["mn-guide-draft","mn-guide-share"],
  rubric: ["as-new","as-save-criterion",{"as-title":"Jasnoća","as-desc":"Navedi opseg i ograničenja."},"as-save-criterion","as-link"],
  hints: ["summary","cc-hint-add"],
  standards: ["as-std-form"],
  blind: ["as-after",{"as-blind-note":"Provjeri obrazloženje."},"as-blind-draft","as-toggle"],
  peer: ["as-task-save", "as-toggle"],
  writing: ["wr-forward","wr-radial","wr-wheel"],
  overview: ["in","wt-next","fit"],
  desk: ["add","wt-next","pdfNext"],
  board: ["zoom","newCard"],
  ink: ["paint","zoom","goVoice"],
  voice: [{"dcTranscript":"Posebno pripaziti na citat."},"sendAudio","goInk"],
  coMentor: ["summary","cc-pair-add"],
  transfer: ["select","packet","preview"],
  live: ["cm-start","cm-role"],
  slides: ["cm-next","cm-present"],
  preflight: ["next","magnify"],
  passport: ["add"],
  defense: ["cc-alt","cc-ask"],
  readiness: ["cc-ready-add"],
  portfolio: ["summary","cc-card-reply"],
};
async function open(browser, width, original, errors) {
  const page = await browser.newPage({ viewport: {width,height:900}, deviceScaleFactor:1,
    serviceWorkers:"block", reducedMotion:"reduce", locale:"hr-HR", timezoneId:"Europe/Zagreb" });
  page.setDefaultTimeout(4500);
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin || !url.pathname.startsWith(prefix)) return route.abort();
    if (!original) return route.continue();
    const path = resolve(reference, url.pathname.slice(prefix.length));
    assert(path.startsWith(reference + sep));
    return route.fulfill({ path });
  });
  await page.clock.setFixedTime(new Date("2026-12-13T10:15:00Z"));
  await page.addInitScript(() => {
    let seed = 127;
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    crypto.randomUUID = () => "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2).padEnd(12,"0").slice(0,12);
    localStorage.clear();
  });
  await page.goto(new URL(prefix+"index.html?studio=home",origin).href);
  await page.locator("#paper").waitFor();
  await page.evaluate(async () => { await Promise.all([...document.fonts].map(face=>face.load())); });
  return page;
}
async function act(page, step) {
  const root = page.locator(".d-content");
  if (typeof step === "object") {
    for (const [id, value] of Object.entries(step)) await root.locator("#"+id).fill(value);
  } else if (step === "select" || step.startsWith("#")) {
    await root.locator(step).first().selectOption({index:1});
  } else {
    const button = root.locator(step === "summary" ? step : '[data-do="'+step+'"]:visible:enabled').first();
    if (step === "packet") {
      const [file] = await Promise.all([page.waitForEvent("download"),button.click()]);
      const data = readFileSync(await file.path());
      await root.locator("#d-packet").setInputFiles({name:file.suggestedFilename(),mimeType:"application/json",buffer:data});
      await root.locator('[data-do="preview"]').waitFor();
      return sha(data);
    }
    await button.click();
  }
}
async function snapshot(page) {
  await page.mouse.move(0,0);
  const state = await page.evaluate(async () => {
    for (const svg of document.querySelectorAll("svg:has(animateMotion),svg:has(animate)")) {
      svg.pauseAnimations();
      svg.setCurrentTime(0);
    }
    await document.fonts.ready;
    await Promise.all([...document.images].filter(el=>el.loading!=="lazy").map(el=>el.decode().catch(()=>{})));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const main = document.querySelector(".d30:not([hidden])") || document.querySelector("#app");
    const inputs = [...main.querySelectorAll("input,textarea,select")].map(el=>[el.value,el.checked]);
    return [main.innerText,inputs];
  });
  // Capturing the whole document can resize the viewport and dismiss the radial menu.
  const image = await page.screenshot({animations:"disabled", caret:"hide"});
  assert.equal(image.readUInt32BE(16),page.viewportSize().width);
  assert.equal(image.readUInt32BE(20),page.viewportSize().height);
  return {state, image};
}
const results = [], openings = [], errors = [];
async function compareOpening(pages, width, id) {
  const [a,b] = await Promise.all(pages.map(snapshot));
  const label = width+"-"+id;
  const pixels = a.image.equals(b.image);
  const state = JSON.stringify(a.state)===JSON.stringify(b.state);
  if (!pixels || !state) console.log("Opening difference", label, {pixels,state});
  openings.push({label, pixels, state, reference:sha(a.image), actual:sha(b.image)});
}
async function check(browser,width) {
  const pages = await Promise.all([true,false].map(flag => open(browser,width,flag,errors)));
  try {
    await Promise.all(pages.map(page => page.locator("#d30-title").waitFor()));
    await compareOpening(pages,width,"home");
    await Promise.all(pages.map(page => page.evaluate(() => { D30.close(); })));
    await compareOpening(pages,width,"review");
    for (const [id,steps] of Object.entries(cases)) {
      if (process.env.ONLY && !process.env.ONLY.split(",").includes(id)) continue;
      let index = 0;
      try {
        await Promise.all(pages.map(async page => {
          await page.evaluate(id => {
            D30.close();
            if (!D30.host.teacher()) D30.host.toggleRole();
            D30.open(id);
          },id);
          await page.locator("#d30-title").waitFor();
        }));
        await compareOpening(pages,width,id);
        for (const step of steps) {
          const label = [width,id,++index,typeof step==="string"?step:"input"].join("-");
          const [left,right] = await Promise.all(pages.map(page=>act(page,step)));
          assert.equal(left,right);
          const [a,b] = await Promise.all(pages.map(snapshot));
          const pixels = a.image.equals(b.image);
          const state = JSON.stringify(a.state)===JSON.stringify(b.state);
          if (!pixels || !state) {
            for (const [suffix,data] of [["zip",a],["app",b]]) {
              writeFileSync(resolve(out,label+"-"+suffix+".png"),data.image);
              writeFileSync(resolve(out,label+"-"+suffix+".json"),JSON.stringify(data.state,null,2));
            }
            console.log("Difference", label, {pixels,state});
          }
          results.push({label, pixels, state, reference:sha(a.image), actual:sha(b.image)});
        }
      } catch (error) {
        const problem = [width,id,index,String(error).slice(0,380)];
        errors.push(problem);
        console.log("Error",problem);
      }
    }
  } finally { await Promise.all(pages.map(page=>page.close())); }
}
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
  args:["--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--disable-partial-raster","--disable-partial-swap","--disable-skia-runtime-opts","--font-render-hinting=none","--force-color-profile=srgb"]});
try {
  for (const width of [1440,400]) await check(browser,width);
  results.sort((a,b)=>a.label.localeCompare(b.label));
  writeFileSync(resolve(out,"interactions.json"),JSON.stringify({results,openings,errors},null,2)+"\n");
  console.log("Compared",results.length,"matching",results.filter(r=>r.pixels&&r.state).length,"errors",errors.length);
  console.log("Openings",openings.length,"matching",openings.filter(r=>r.pixels&&r.state).length);
  assert.deepEqual(errors,[]);
  assert(openings.every(r=>r.pixels&&r.state));
  if (!process.env.ONLY) assert.equal(openings.length,102);
  assert(results.length && results.every(r=>r.pixels&&r.state));
} finally { await browser.close(); }
