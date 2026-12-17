// Run against a local build and the unmodified teacher dist from the Studio 60 archive.
// node scripts/teacher-review-interactions.mjs /path/to/Nastavnik/dist http://127.0.0.1:9342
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
const out = resolve("viz-out/teacher-review");
mkdirSync(out, { recursive: true });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const errors = [], results = [];
const entry = new URL(prefix + "index.html", origin).href;

// Plain steps click data-act, ? selects by CSS, ! sends a key, @ fills a field,
// % selects an option. Grouped steps capture a single paused playback frame.
function scenarios(width) {
  const mob = width < 1050;
  const panel = mob ? "showPanel" : null;
  const menu = mob ? "menu" : null;
  const versions = '?#toolbar [data-act="versions"]';
  return {
    "quote": ['range', 'selectedComment', '@newBody=Odlično pitanje.', 'close', 'range', 'selectedComment', 'submit'],
    "quick": ['range', '?#float [data-act^="quick:"]', 'submit'],
    "quote-link": ['range', 'join', 'addPlace', 'clip:b', 'keepClip', 'untie:1', 'cancelLink'],
    "quote-replay": ['range', 'sentenceHere', 'lineTo:1', 'lineTo:2', 'lineTo:3', 'lineClose'],
    "hold": ['holdDown', 'holdUp', 'passage:b', 'holdDown', 'holdUp'],
    "map-jump": ['about', 'map', 'mapPin:j', 'proofSpot:6'],
    "keyboard": ['!j', '!j', '!k', '!Escape', '!f', '!Escape'],
    "manual": ['updates', 'us:1', 'us:-1', '?dialog details.x-chapter summary', 'uj:2', '?dialog [data-act^="atChange:"]'],
    "student": ['role', 'new', 'chooseAnchor', 'paragraphComment:a', '@newBody=Je li ovo primjereno?', 'submit'],
    "remove-template": ['about', 'bank', '?dialog [data-act^="editQuick:"]', '?dialog [data-act^="trashQuick:"]', '?dialog [data-act^="deleteQuick:"]'],
    "validate": [versions,'pickCompare', '%va=2', '%vb=2', 'submit', '%vb=3', 'submit'],
    "proof-keep": ['plan', 'sharePlan', 'openStudentPlan', 'revise:1', 'revKind:keep', '@revWhy=Smatram da je veličina uzorka opravdana.', 'submit', 'previewAsTeacher:1', 'approve:1'],
    "students-role": ['role', 'about', 'versions', 'version:2'],
    "versions": [versions,'version:1',versions,'version:2',versions,'version:3',versions,'pickCompare', '%va=1', 'submit'],
    "compare": ['mode:compare',panel,'diffStack', 'diffStep',panel,'diffInline', 'diffStep'],
    "notes": [menu,'notes', '@private=Privatni plan za konzultacije.', 'close', 'notes'],
    "updates": ['updates', 'uf:related', 'uf:added', 'uf:removed', 'uf:incoming', 'uf:tasks', 'uf:all', 'readAll', 'confirmRead'],
    "search": ['!Control+k', '@query=politika', '@query=nepostojecapretraga', '@query=izbor', '!Enter'],
    "theme": ['?#toolbar [data-act="appearance"]', 'uiTheme:light', 'paperTheme:light', 'zoom:10', 'zoom:reset', 'focus', '!Escape'],
    "tour": ['about', 'keys', 'about', 'resetAsk', 'close'],
    "map": ['about', 'map'],
    "facts": [menu,'facts', 'versions'],
    "text": ['passage:a', 'trail:a', 'trailDiff:a', 'trail:a', 'goBlock:a'],
    "sentences": ['passage:a', 'sentence:a', 'line:a_0', 'lineNext', 'lineBack', 'lineClose'],
    "link": ['passage:a', 'joinBlock:a', 'addPlace', 'clip:b', 'pickSentence:0', 'keepClip', 'finishLink', '@newBody=Zašto su povezana ova dva odlomka?', 'submit'],
    "comments": [panel,'filter:all', 'filter:done', 'filter:open', 'select:2', 'links:2', 'follow:2', 'reply:2', '@replyInput=Možete li ovo dodatno objasniti?', '!Control+Enter'],
    "resolve": [panel,'pin:1', 'pin:1', 'resolve:1', 'filter:done', 'select:1', 'resolve:1'],
    "draft": ['new', '@newBody=Što želite postići?', 'chooseAnchor', 'paragraphComment:a', '%kind=edit', '@suggestion=Nova rečenica.', '?#addPlan', '!Control+Enter'],
    "bank": ['new', 'bankIn', 'editQuick:0', '@quickName=Literatura', '@quickText=Je li literatura provjerena?', 'submit', '?dialog [data-act^="insertQuick:"]'],
    "plans": ['plan', '@planNote=Poruka za studenta', 'planDown:0', 'planUp:1', '@planDue=2027-01-11', 'previewPlan', 'sharePlan', 'openStudentPlan', 'review:1', '@reviewText=Kada možemo dogovoriti konzultacije?', 'submit'],
    "revise": ['plan', 'sharePlan', 'openStudentPlan', 'revise:1', 'revKind:keep', 'revKind:edit', 'sampleRevision', '@revWhy=Pojašnjena je glavna tvrdnja.', 'submit', 'previewAsTeacher:1', 'approve:1'],
    "proof": ['about', 'proof:6', 'giveBack:6', '@decision=Molim raspravi i ograničenja zaključka.', 'giveBack:6'],
    "minutes": ['about', 'tourMeet', '%meetKind=agreed', '@meetText=Dogovorena je dopuna uvoda.', 'discuss:1', 'minutes', '@meetingDue=2027-02-01', 'createMinutes', 'download', 'switchFor:1', 'ack:1', 'records'],
    "replay": [['mode:replay', 'back'],'forward', 'speed', 'passages',['playFor:b', 'back'],'forward',mob?'mode:read':'backToBlock'],
  };
}

async function setup(browser, width, original) {
  const page = await browser.newPage({
    viewport: { width, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce",
    serviceWorkers: "block", timezoneId: "Europe/Zagreb", locale: "hr-HR",
  });
  page.setDefaultTimeout(7500);
  page.on("pageerror", e => errors.push([width, original, e.message]));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin.origin || !url.pathname.startsWith(prefix)) return route.abort();
    if (!original) return route.continue();
    const path = resolve(reference, url.pathname.slice(prefix.length));
    assert(path.startsWith(reference + sep));
    return route.fulfill({ path });
  });
  // Advance time per action. A toast must not disappear on just one side
  // while the host is encoding the other page's screenshot.
  await page.clock.install({ time:new Date("2026-12-13T10:14:00Z") });
  await page.clock.pauseAt(new Date("2026-12-13T10:15:00Z"));
  await page.addInitScript(() => {
    let seed = 127;
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const hex = () => Math.floor(Math.random() * 65536).toString(16).padStart(4, "0");
    crypto.randomUUID = () => hex()+hex()+"-"+hex()+"-4"+hex().slice(1)+"-a"+hex().slice(1)+"-"+hex()+hex()+hex();
  });
  await page.goto(entry);
  await page.clock.runFor(100);
  return page;
}

async function act(page, step) {
  if (step === "range") {
    const paragraph = page.locator('[data-text="a"]');
    await paragraph.scrollIntoViewIfNeeded();
    await paragraph.evaluate(el => {
      const selection = getSelection(), range = document.createRange();
      const node = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
      range.setStart(node, 0);
      range.setEnd(node, Math.min(node.length, 24));
      selection.removeAllRanges();
      selection.addRange(range);
    });
    await page.clock.runFor(100);
    await page.locator('[data-act="selectedComment"]').waitFor();
    return;
  }
  if (step === "holdDown") return page.keyboard.down("v");
  if (step === "holdUp") return page.keyboard.up("v");
  if (step === "submit") return page.locator("dialog[open] [type=submit],#replyform [type=submit]").first().click();
  if (step === "download") {
    const [download] = await Promise.all([
      page.waitForEvent("download"), page.locator('[data-act="printMinutes:1"]').click()
    ]);
    return [download.suggestedFilename(), sha(readFileSync(await download.path()))];
  }
  if (step.startsWith("!")) return page.keyboard.press(step.slice(1));
  if (step.startsWith("?")) return page.locator(step.slice(1)).first().click();
  if (step.startsWith("@") || step.startsWith("%")) {
    const [key, value] = step.slice(1).split("=");
    const field = page.locator("#" + key);
    return step.startsWith("@") ? field.fill(value) : field.selectOption(value);
  }
  const scope = await page.locator("dialog[open]").count() ? "dialog " : "";
  await page.locator(scope + '[data-act="' + step + '"]:visible').first().click();
}

async function snapshot(page) {
  await page.mouse.move(1, 1);
  await page.clock.runFor(120);
  const state = await page.evaluate(async () => {
    for (const svg of document.querySelectorAll("svg:has(animateMotion),svg:has(animate)")) {
      svg.pauseAnimations();
      svg.setCurrentTime(0);
    }
    await document.fonts.ready;
    const inputs = [...document.querySelectorAll("input,textarea,select")].map(el => [el.value, el.checked]);
    return [document.querySelector("#modalHeading")?.textContent || "", document.body.innerText, JSON.stringify(localStorage), inputs];
  });
  return {state, image: await page.screenshot({animations:"disabled", caret:"hide"})};
}

async function run(width) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--disable-dev-shm-usage", "--disable-background-networking", "--disable-gpu", "--disable-partial-raster",
      "--disable-partial-swap", "--disable-skia-runtime-opts", "--font-render-hinting=none", "--force-color-profile=srgb"]
  });
  try {
    for (const [scenario, steps] of Object.entries(scenarios(width))) {
      if (process.env.ONLY && !process.env.ONLY.split(",").includes(scenario)) continue;
      const pages = await Promise.all([true, false].map(original => setup(browser, width, original)));
      let index = 0;
      try {
        await Promise.all(pages.map(async page => {
          await page.locator("#paper").waitFor();
          await page.evaluate(async () => {
            await Promise.all([...document.fonts].map(face => face.load()));
            await document.fonts.ready;
          });
        }));
        for (const item of steps.filter(Boolean)) {
          const actions = Array.isArray(item) ? item : [item];
          const action = actions.at(-1).split("=")[0].replace(/[^\w-]/g, "_");
          const label = [width, scenario, ++index, action].join("-");
          for (const step of actions) {
            const [a, b] = await Promise.all(pages.map(page => act(page, step)));
            assert.deepEqual(a, b);
          }
          const [a, b] = await Promise.all(pages.map(snapshot));
          const pixels = a.image.equals(b.image);
          const state = JSON.stringify(a.state) === JSON.stringify(b.state);
          if (!pixels || !state) {
            for (const [suffix, data] of [["zip",a], ["app",b]]) {
              writeFileSync(resolve(out, label + "-" + suffix + ".png"), data.image);
              writeFileSync(resolve(out, label + "-" + suffix + ".json"), JSON.stringify(data.state, null, 2));
            }
            console.log("Difference", label, {pixels, state});
          }
          results.push({label, pixels, state, reference:sha(a.image), actual:sha(b.image)});
        }
      } catch (error) {
        const problem = [width, scenario, index, String(error).slice(0, 380)];
        errors.push(problem);
        console.log("Error", problem);
      } finally { await Promise.all(pages.map(page => page.close())); }
      console.log(width, scenario, index);
    }
  } finally { await browser.close(); }
}

for (const width of [1440,400]) await run(width);
results.sort((a,b) => a.label.localeCompare(b.label));
writeFileSync(resolve(out, "interactions.json"), JSON.stringify({results,errors}, null, 2) + "\n");
console.log("Compared", results.length, "matching", results.filter(r => r.pixels && r.state).length, "errors", errors.length);
assert.deepEqual(errors, []);
assert(results.length && results.every(r => r.pixels && r.state));
