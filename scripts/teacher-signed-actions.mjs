// Set STUDENT_DIST to the student dist directory to pair the table audit with the same input.
// With STUDENT_DIST and COMPARE_SIGNED=tables, compare editable tables across roles separately.
// Run from the repository root with a local Next build and the original teacher dist.
// CHROMIUM_PATH=/tmp/chromium node scripts/teacher-signed-actions.mjs /path/to/Nastavnik/dist http://127.0.0.1:9496
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { createHash } from "node:crypto";
import { headerCss, insertReplay } from "./teacher-reference/replay-header.mjs";
import { snapshot } from "./teacher-reference/snapshot.mjs";
import assert from "node:assert/strict";
const { chromium, expect } = createRequire(resolve("packages/app/package.json"))("@playwright/test");
const reference = resolve(process.argv[2]);
const origin = new URL(process.argv[3]).origin;
assert(["localhost","127.0.0.1"].includes(new URL(origin).hostname));
const rehearsal = process.env.COMPARE_SIGNED === "rehearsal";
const comparePractice = rehearsal || process.env.COMPARE_SIGNED === "practice";
const comparePreviews = process.env.COMPARE_SIGNED === "previews";
const compareSteps = process.env.COMPARE_SIGNED === "steps";
const diagnostic = rehearsal || compareSteps || process.env.COMPARE_SIGNED === "same-input";
const compareTables = process.env.COMPARE_SIGNED === "tables";
const compare = compareTables || comparePreviews || diagnostic || process.env.COMPARE_SIGNED === "1";
const prefix = "/aplikacija/studio60/";
const out = resolve(process.env.REPORT_DIR || (rehearsal ? "viz-out/teacher-rehearsal" : comparePractice ? "viz-out/teacher-practice" : comparePreviews ? "viz-out/teacher-previews" : compareSteps ? "viz-out/teacher-steps" : diagnostic ? "viz-out/teacher-same-input" : "viz-out/teacher-signed"));
mkdirSync(out, { recursive: true });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const vectors = JSON.parse(readFileSync("src/client/migration-contract-vectors.generated.json","utf8"));
const fixture = (route, name) => vectors.find(v => v.route === route && v.name === name).response.body;
const signed = vectors.find(v => v.route === "teacher.submission-receipt.get" && v.response.body.state === "potvrdeno").response.body;
const { documentId, principalId:studentId, assignmentId } = signed.receipt.payload;
const profile = {...fixture("profile.me.get","teacher-without-name"),roles:["teacher"]};
const errors = [], results = [];
const opts = {viewport:{width:Number(process.env.VIEW_WIDTH || 1440),height:900},reducedMotion:"reduce",serviceWorkers:"block",locale:"hr-HR",timezoneId:"Europe/Zagreb"};
async function open(browser, sample, root = reference) {
  const page = await browser.newPage(opts);
  page.setDefaultTimeout(7500);
  page.on("pageerror", e => errors.push(e.message));
  if(rehearsal)await page.clock.install();
  await page.clock.setFixedTime(new Date("2026-12-13T10:15:00Z"));
  // The two sample pages generate independent blind-review codes. Use
  // repeatable, unique fixture IDs in the local sample pages only.
  if (comparePractice || comparePreviews) await page.context().addInitScript(studioPath => {
    const copy=location.pathname===studioPath.replace("index.html","review.html")&&location.search==="?rehearsal";
    if (!copy && (location.pathname !== studioPath || window !== window.top)) return;
    let counter = 0;
    let seed = 127;
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    crypto.randomUUID = () => {
      const id = ++counter;
      const prefix = Math.imul(id, 0x9e3779b1) >>> 0;
      return prefix.toString(16).padStart(8, "0")+"-0000-4000-8000-"+id.toString(16).padStart(12, "0");
    };
  }, prefix+"index.html");
  await page.route("**/*",route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!sample) return route.continue();
    if (!url.pathname.startsWith(prefix)) return route.abort();
    const path = resolve(root, url.pathname.slice(prefix.length));
    assert(path.startsWith(root + sep));
    return route.fulfill({ path });
  });
  return page;
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
}
async function mountTeacher(page, model) {
  const work = {...fixture("teacher.work.get","middle-work"),documentId,assignmentId,studentId,studentName:model.author,
    prevDocumentId:null,nextDocumentId:null};
  // Derive every paragraph directly from the original teacher manuscript, with the IDs required by the editor.
  let seq = 0;
  const node = (text, heading=false) => ({id:"00000000-0000-4000-8000-"+String(++seq).padStart(12,"0"),
    ...(heading ? {type:"heading",level:1} : {type:"paragraph"}),children:[{type:"text",text,marks:[]}]});
  const nodes = model.chapters.flatMap(ch => [node(ch.title,true), ...ch.blocks.map(b=>node(b.text))]);
  const body = JSON.stringify(canonical({schemaVersion:3,sources:[],nodes}));
  const course = {id:"00000000-0000-4000-8000-0000000000c1",name:"Fakultet političkih znanosti",academicYear:"2026/2027",aiPolicy:"partially_allowed",
    assignments:[{id:assignmentId,title:model.title,workType:"master_thesis",opensAt:"2026-10-01T08:00:00.000Z",dueAt:"2026-12-20T22:59:00.000Z",currentVersion:1,enrolledStudents:1}]};
  const versions = ["2026-12-11","2026-11-28","2026-11-17"].map((day,i)=>({kind:"submission",revision:3-i,savedMinute:day+"T12:00:00.000Z",afterDeadline:false}));
  let studio = {scope:profile.journalScope,state:"{}",revision:0};
  const replies = new Map([
    ["/me",profile],["/teacher/access",{access:"allowed",scope:"a".repeat(64)}],["/teacher/courses",{courses:[course]}],
    ["/profile/interface-locale",{locale:null}],["/comments/list",{comments:[]}],["/revision-requests/list",{requests:[]}],
    ["/evidence/replay",{replayFormat:"ductus-evidence-replay-v1",segmentCount:0,head:null,from:0,next:null,startDocument:null,segments:[],resumeDocuments:{}}],
    ["/teacher/works/"+documentId,work],["/teacher/assignments/"+assignmentId+"/students/"+studentId+"/submission",signed],
    ["/works/"+documentId+"/consultation-records",{records:[]}],["/works/"+documentId+"/origin-composition/v2",fixture("work.origin-composition-second.get","nothing-recorded")],
    ["/works/"+documentId+"/milestones",{milestones:[]}],["/works/"+documentId+"/versions",{versions,nextBeforeRevision:null}],
    ["/notifications",{notifications:[]}],
    ["/works/"+documentId+"/studio-exchange/portfolio",{items:[],candidates:[]}],
    ["/works/"+documentId+"/studio-exchange/audio",{items:[],candidates:[]}],
  ]);
  await page.route("**/api/v1/**",route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname.slice("/api/v1".length);
    if (path === "/live/"+documentId) return route.fulfill({contentType:"application/json",body,headers:{...(compare ? {'ductus-live-state':'submitted'} : {}),etag:'"'+sha(body)+'"'}});
    if (path === "/teacher/works/"+documentId+"/studio") {
      if (route.request().method()==="PUT") {
        const update = route.request().postDataJSON();
        assert.equal(update.scope,studio.scope);
        assert.equal(update.revision,studio.revision);
        studio = {...studio,revision:studio.revision+1,state:update.state};
      }
      return route.fulfill({json:studio});
    }
    if (path === "/comments/create" || !["GET","POST"].includes(route.request().method())) errors.push("Unexpected write "+path);
    return replies.has(path) ? route.fulfill({json:replies.get(path)}) : route.fulfill({status:404,json:{error:"not_found"}});
  });
  await page.goto(origin+"/aplikacija/nastavnik/rad/"+documentId);
  await page.locator("p[data-node-id]").first().waitFor({timeout:15000});
  await page.getByRole("button",{name:"Studio",exact:true}).click();
  const live = page.frameLocator('iframe[title="Ductura Studio"]');
  await live.getByRole("searchbox",{name:"Pretraži sve alate"}).waitFor();
  const snapshot = await live.locator("body").evaluate(()=>D30.host.read());
  assert.equal(snapshot.teacher,true);
  assert.equal(snapshot.demo,false);
  assert.equal(snapshot.canEdit,false);
  assert.equal(snapshot.title,model.title);
  assert.deepEqual(snapshot.chapters.map(c=>[c.title,...c.blocks.map(b=>b.text)]),model.chapters.map(c=>[c.title,...c.blocks.map(b=>b.text)]));
  console.log("Matched",snapshot.chapters.length,"chapters and",snapshot.blocks.length,"paragraphs", snapshot.version);
  return {live, state:()=>({...studio,edition:snapshot.version||'live'})};
}
async function go(frame, n, expected) {
  const search = frame.getByRole("searchbox",{name:"Pretraži sve alate"});
  if (!await search.isVisible()) await frame.locator("button.d-logo").click();
  await search.fill(String(n));
  const hits = frame.locator(".d-directory button:not([hidden])");
  assert.equal(await hits.count(),1);
  assert.equal(await hits.getAttribute("data-dgo"),expected.id);
  await search.press("Enter");
  await frame.locator("#d30-title").waitFor();
  assert.equal(await frame.locator("#d30-title").textContent(),expected.title);
}
async function inventory(frame) {
  return frame.locator(".d-content").evaluate(el=>{
    const visible = q=>[...el.querySelectorAll(q)].filter(x=>x.getClientRects().length);
    return {buttons:[...new Set(visible("[data-do]:enabled").map(e=>e.dataset.do))],
      fields:visible("input,textarea,select").map(e=>e.id || e.name), text:el.innerText.slice(0,200)};
  });
}
const scenarios = {
  1: ["rg-tags"], 2:["pdf","src-next","src-draw"], 3:["ev-new-table",{"ev-name":"Aktivnosti izvan mreže","ev-raw":"Praćenje objava;Ukupno;Aktivni\nSvaki dan;60;38\nRjeđe;60;24"},"ev-confirm-table","link38",{"ev-value":"39"},"ev-set-value"],
  4:["moveDown","offerOrder"], 5:["ev-new",{"ev-term":"Sudjelovanje","ev-def":"Uključivanje u aktivnosti zajednice.","ev-trans":"Participation","ev-abbr":"Sudj."},"ev-save-term"],
  6:["ev-edit",{"ev-forms":"sudjelovanja","ev-vars":"participacija"},"ev-save-term"],
  7:[{"d-send-start":1},"packet","preview","release"],8:["src-sync","src-swap",{"src-search":"mlad"},"src-search"],
  9:[{"src-caption":"Usporedba skupina"},"src-commit"],10:[{"rg-chapter":1},"rg-clear"],
  11:["as-new",{"as-title":"Jasnoća","as-desc":"Navedi opseg i ograničenja."},"assessment-info","as-save-criterion","as-link","as-add-link"],
  12:["as-pick","as-link",{"as-paragraph":1},"as-add-link"],13:["as-after",{"as-blind-note":"Provjeri obrazloženje."},"blind-notice","as-blind-draft"],
  14:[{"cc-prompt":"Što se zaključuje?","cc-hint-1":"Pregledaj polazište.","cc-hint-2":"Usporedi uzorke.","cc-transfer":"Provjeri zaključak."},"cc-hint-create"],
  15:["cc-hint-add"],16:[{"dcTranscript":"Posebno pripaziti na citat."},"sendAudio"],
  17:["paint","zoom"],18:['?[data-do=as-std-form][data-id=new]',{"as-set-title":"Provjera rada","as-set-course":"Politika","as-set-kind":"Diplomski"},"as-std-save"],
  19:['?[data-do=as-std-form][data-id=example]',{"as-example-title":"Primjer","as-example-text":"Usporedba dviju skupina.","as-example-why":"Uzorci se razlikuju."},"as-std-save"],
  20:[{"cc-focus":"Dopuni uvod."},"cc-ready-save"],21:[{"cc-question":"Koje je istraživačko pitanje?","cc-premise":"Mijenjamo uzorak.","cc-what":"Mijenja li se rezultat?"},"cc-save-q"],
  22:["cc-alt"],23:["rating","as-submit"],24:["rg-review-add","rg-review-mark",{"rg-block":1,"rg-private":"Nalaz o uzorku treba poduprijeti."},"rg-review-save"],25:[{"cc-partner":"Drugi mentor","cc-topic":"Usporedba","cc-lead":"Navesti veličinu uzorka."},"cc-pair-create"],
  26:["preview-role",{"as-task":"Osvrt na metodologiju."},"as-task-save"],27:["ev-open-term"],28:["ev-attach","ev-audit"],
  29:[{"dcTitle":"Uvod","dcBody":"Početna ideja."},"storeCard","zoom"],30:["cc-portfolio-open"],
  31:["df-diff","df-whole"],32:["df-only-open"],
  33:["lit-matrix","lit-row-add",{"lit-title":"Participation in America: Political Democracy and Social Equality","lit-author":"Verba, Sidney i Nie, Norman H.","lit-year":"1972"},"lit-row-save","@33","lit-link-save","lit-mute","lit-mute"],
  34:["sc-import",{"sc-name":"Ispitanici","sc-raw":"Skupina;Ukupno;Odaziv\nA;40;22\nB;32;12"},"sc-save-local",{"sc-label":"Analiza odaziva"},"sc-save"],
  35:["df-glossary"],36:["shelf-paragraph"],
  37:[{"mn-mq":1,"mn-mm-first":6,"mn-mm-to":7,"mn-mr-first":9,"mn-mr-to":10},"mn-parts-save",{"mn-level":1,"mn-review":"Obrazložen je odabir uzorka."},"mn-method-save"],
  38:[{"mn-meaning":"Usporedba skupina ispitanika."},"mn-meaning-confirm"],
  39:[{"mn-group":"Seminar","mn-guide-title":"Uputa za grupu","mn-guide-body":"Zabilježi veličinu uzorka.","mn-steps":"Pripremi tablicu."},"mn-guide-draft","mn-guide-share"],
  40:["mn-lens-go",{"mn-lens-text":"Provjeriti navode o uzorku."},"mn-lens-save"],
  41:[{"mn-topic":"Usporedba","mn-opt-a":"Opiši uzorak.","mn-opt-b":"Dodaj tablicu."},"mn-advice-create"],
  42:[{"mn-promised":"Dopuna uvoda."},"mn-proposal"],
  43:["lit-row-add",{"lit-title":"A conceptual map of political participation","lit-author":"van Deth, Jan W.","lit-year":"2014"},"lit-row-save"],
  44:["lit-rel-add",{"lit-first":0,"lit-second":1,"lit-reason":"Slična područja istraživanja."},"lit-rel-save"],45:[{"lit-page":"14","lit-quote":"Političko sudjelovanje."},"lit-cite-save"],46:["sc-add",{"sc-decision":"Usporedba skupina","sc-why":"Uzorci nisu iste veličine."},"sc-commit"],47:["sc-begin"],48:["sc-style","sc-cell"],
  49:["wr-forward"],50:["in","wt-next","fit"],51:["add","wt-next","?.wt-presets summary",{"wt-preset":"Raspored za pripremu"},"save"],52:["wr-radial"],53:['?[data-do=wr-bar][aria-pressed=false]'],
  54:[{"wrNote":"Pročitan uvod","wrNext":"Provjeri uzorak"},"wr-save"],
  55:["cm-frag",{"cm-question":"Što podupire ovu tvrdnju?"}],56:[{"cm-source":1},"cm-frag"],57:["cm-whole",{"cm-question":"Kako biste obrazložili suprotan stav?"}],
  58:["cm-add","cm-frag",{"cm-caption":"Uvod","cm-notes":"Privatne bilješke za pripremu"},"cm-save-slide","cm-present","cm-leave"],59:["next","magnify"],60:["add",{"wt-entry":"Uvod je pregledan."},"publish","exportFile"],
};
async function act(page, frame, step, actions, { inspectPreview, previewTool } = {}) {
  const panel=frame.locator(".d-content");
  if(step==="shelf-paragraph"){
    const field=panel.locator("#df-active");
    const before=await field.inputValue();
    const next=await field.evaluate(el=>el.options[el.selectedIndex===0?1:0].value);
    assert.notEqual(next,before);
    await field.selectOption(next);
    await expect(field).toHaveValue(next);
    return;
  }
  if(step==="assessment-info"){
    const menu=frame.locator("[data-sys=teacher]");
    await menu.click();
    await frame.locator("#d-teacher [data-do=as-assessment-info]").click();
    await expect(panel.locator("#as-info")).toContainText("ostaju privatni");
    await expect(panel.locator("#as-info")).toBeFocused();
    await panel.locator("[data-do=as-close-info]").click();
    await expect(panel.locator("#as-info")).toHaveCount(0);
    await expect(menu).toBeFocused();
    await expect(panel.locator("#as-title")).toHaveValue("Jasnoća");
    await expect(panel.locator("#as-desc")).toHaveValue(scenarios[11][1]["as-desc"]);
    return;
  }
  if(step==="blind-notice"){
    await expect(panel.locator("#as-blind-note")).toHaveValue(scenarios[13][1]["as-blind-note"]);
    await expect(panel.locator("#as-blind-note")).toHaveAttribute("aria-describedby","as-comment-info");
    await expect(panel.locator("#as-comment-info")).toBeVisible();
    await expect(panel.locator("#as-comment-info")).toContainText("ima tvoje ime");
    for(const selector of ["#as-blind-note","[data-do=as-blind-share]"]){
      await expect(panel.locator(selector)).toHaveAccessibleDescription(/ima tvoje ime/);
    }
    return;
  }
  if(["preview-role","preview-slides","preview-student","preview-blind"].includes(step)) {
    const peer=step==="preview-role";
    const tool=peer?"peer":step==="preview-slides"?"slides":previewTool;
    const label=peer?"Isprobaj kao recenzent":step==="preview-slides"?"Uredi kao student":
      step==="preview-blind"?"Pogledaj kao student":"Isprobaj kao student";
    const launch=panel.getByRole("button",{name:label,exact:true});
    await launch.click();
    if(frame===page||rehearsal){
      await expect(frame.locator(".d-role")).toHaveText("Student");
      await frame.locator("[data-sys=role]").click();
      await expect(frame.locator(".d-role")).toHaveText("Nastavnik");
      await frame.locator(".d-toast").waitFor({state:"hidden",timeout:6000});
      return;
    }
    const link=page.getByRole("link",{name:peer?/Isprobaj kao recenzent/:/Isprobaj kao student/});
    const href=await link.getAttribute("href");
    assert.equal(href,prefix+"index.html?studio="+tool+"&preview=student");
    const [demo]=await Promise.all([
      page.waitForEvent("popup",{timeout:7500}),
      link.click(),
    ]);
    try {
      await demo.waitForURL(origin+href,{timeout:7500});
      await expect(demo.locator("#d30-title")).toHaveText(actions.find(a=>a.id===tool).title);
      assert.deepEqual(await demo.evaluate(()=>[D30.host.read().demo,D30.host.teacher()]),[true,false]);
      if(inspectPreview) await inspectPreview(demo);
    } finally { await demo.close(); }
    await page.getByRole("button",{name:"Natrag u Studio"}).click();
    await expect(panel).toBeVisible();
    await expect(launch).toBeFocused();
    assert.deepEqual(await panel.evaluate(()=>[D30.host.read().demo,D30.host.teacher()]),[false,true]);
    return;
  }
  if (typeof step === "object") {
    for(const [key,value] of Object.entries(step)) {
      const field=panel.locator("#"+key);
      if(typeof value==="number") await field.selectOption({index:value});
      else await field.fill(value);
    }
    return;
  }
  if(step==="link38") {
    await panel.locator('[data-do=ev-cell][data-r="0"][data-c="2"]').click();
    for (const [id,part] of [["ev-pid","Među 60 studenata"],["ev-token","38 ·"]]) {
      const field=panel.locator("#"+id);
      const value=await field.locator("option").filter({hasText:part}).first().getAttribute("value");
      assert(value);
      await field.selectOption(value);
    }
    await panel.locator("[data-do=ev-link]").click();
    await panel.locator("[data-do=ev-unlink]").first().waitFor();
    return;
  }
  if(step==="release") return frame.locator("[data-sys=release]").click();
  if(rehearsal && frame!==page && (step==="exportFile"||step==="packet")){
    await panel.locator(step==="packet"?"[data-do=packet]":"[data-do=export]").click();
    if(step==="packet")await expect(panel.locator("[data-do=preview]")).toBeVisible();
    return;
  }
  if(step==="exportFile") {
    const [download] = await Promise.all([page.waitForEvent("download"),panel.locator("[data-do=export]").click()]);
    const body=readFileSync(await download.path(),"utf8");
    assert(body.includes("Uvod je pregledan."));
    assert(!body.includes("Privatne bilješke za pripremu") && !body.includes("Nalaz o uzorku treba poduprijeti."));
    return;
  }
  if(step==="as-pick" && await panel.locator("#as-choose").isVisible()) {
    await panel.locator("#as-choose").selectOption({index:0});
    return;
  }
  if(step==="rating") return panel.locator('[name="as-rating"]').first().check({force:true});
  if(step==="pdf" || step==="src-next") {
    if(step==="pdf") await panel.locator("#src-upload").setInputFiles(resolve(reference,"studio/source-assets/ogledni-prilog.pdf"));
    else await panel.locator("[data-do=src-next]").click();
    await panel.locator("canvas.src-sheet").waitFor({timeout:10000});
    return;
  }
  if(step==="packet") {
    const [download]=await Promise.all([page.waitForEvent("download"),panel.locator("[data-do=packet]").click()]);
    const buffer=readFileSync(await download.path());
    await panel.locator("#d-packet").setInputFiles({name:download.suggestedFilename(),mimeType:"application/json",buffer});
    return;
  }
  if(step==="ev-new-table" || step==="rg-review-add" || (step==="cm-add" && frame!==page && !rehearsal)){
    await frame.locator("[data-sys=teacher]").click();
    await frame.locator('#d-teacher [data-do="'+step+'"]').click();
    return;
  }
  if(step==="cc-portfolio-open"){
    await expect(panel).toContainText("Nema podijeljenih osvrta.");
    const menu=frame.locator("[data-sys=teacher]");
    await menu.focus();
    await menu.press("Enter");
    await expect(menu).toHaveAttribute("aria-expanded","true");
    const shared=frame.getByRole("button",{name:"Otvori podijeljene osvrte"});
    await menu.press("Tab");
    await expect(shared).toBeFocused();
    await shared.press("Enter");
    const portfolio=page.getByRole("region",{name:"Portfelj napretka",exact:true});
    await expect(portfolio).toContainText("Nema podijeljenih osvrta.");
    const all=portfolio.getByRole("button",{name:/Sve vještine/});
    await all.click();
    await expect(all).toHaveAttribute("aria-pressed","true");
    await expect(portfolio).not.toContainText(scenarios[13][1]["as-blind-note"]);
    await expect(portfolio).not.toContainText(scenarios[24][2]["rg-private"]);
    await portfolio.getByRole("button",{name:"Natrag u Studio"}).click();
    await expect(portfolio).toBeHidden();
    await expect(panel).toBeVisible();
    await expect(shared).toBeFocused();
    await shared.press("Escape");
    await expect(menu).toBeFocused();
    await expect(menu).toHaveAttribute("aria-expanded","false");
    return;
  }
  if(step.startsWith("@")) return go(frame,+step.slice(1),actions[+step.slice(1)-1]);
  await panel.locator(step.startsWith("?") ? step.slice(1) : '[data-do="'+step+'"]:enabled:visible').first().click({timeout:4000});
}

// These signed controls have no teacher equivalent in the sample. Confirm their
// effects independently, without turning a successful action into a pixel match.
async function privateTarget(panel,step){
  if(step==="ev-attach")return panel.locator("#ev-attach").inputValue();
  if(step==="rg-review-mark")return panel.locator("#rg-block").inputValue();
  if(step==="rg-review-save")return {
    block:await panel.locator("[data-hypothesis]").getAttribute("data-hypothesis"),
    finding:await panel.locator("#rg-block").inputValue(),
    note:scenarios[24][2]["rg-private"],
  };
  if(step==="as-blind-draft"){
    const selected=panel.locator(".as-blind-line[aria-pressed=true]");
    return selected.evaluate(el=>D30.host.read().blocks.filter(b=>b.text?.trim()&&!/^h[1-6]$/.test(b.kind))[+el.dataset.id].id);
  }
}
async function verifyPrivateAction(panel,n,step,before,state){
  if(step==="as-blind-draft"){
    assert(before);
    await expect.poll(()=>JSON.parse(state().state)[state().edition]?.assessment?.blind?.notes?.at(-1))
      .toMatchObject({block:before,text:scenarios[13][1]["as-blind-note"],shared:false});
    return;
  }
  if(![3,24,28,58].includes(n))return;
  if(typeof step==="object"){
    for(const [key,value] of Object.entries(step)){
      const field=panel.locator("#"+key);
      if(typeof value==="number")assert.equal(await field.evaluate(e=>e.selectedIndex),value);
      else await expect(field).toHaveValue(value);
    }
    return;
  }
  switch(step){
    case "ev-new-table":return expect(panel.locator("#ev-raw")).toBeEditable();
    case "ev-confirm-table":
      await expect(panel.locator("#ev-set option:checked")).toHaveText("Aktivnosti izvan mreže");
      return expect(panel.locator('[data-do=ev-cell][data-r="0"][data-c="2"]')).toHaveText("38");
    case "link38":
      await expect(panel.locator("#ev-value")).toHaveValue("38");
      return expect(panel.locator("[data-do=ev-unlink]")).toHaveCount(1);
    case "ev-set-value":
      await expect(panel.locator('[data-do=ev-cell][data-r="0"][data-c="2"]')).toHaveText("39");
      return expect(panel).toContainText("38 → 39");
    case "rg-review-add":
      await expect(panel.locator("#rg-block")).toBeFocused();
      return expect(panel.locator("[data-do=rg-review-mark]")).toBeEnabled();
    case "rg-review-mark":
      assert(before);
      await expect(panel.locator("[data-hypothesis]")).toHaveAttribute("data-hypothesis",before);
      return expect(panel.locator("#rg-private")).toBeEditable();
    case "rg-review-save":
      assert(before.block && before.finding && before.block!==before.finding);
      await expect.poll(()=>JSON.parse(state().state)[state().edition]?.reasoning?.markedHypotheses?.find(item=>item.block===before.block))
        .toMatchObject(before);
      await expect(panel.locator("#rg-private")).toHaveValue("Nalaz o uzorku treba poduprijeti.");
      return expect(panel.locator("#rg-question")).toHaveValue("");
    case "ev-attach":
      assert(before);
      return expect(panel.locator("[data-do=ev-detach]")).toHaveAttribute("data-pid",before);
    case "ev-audit":return expect(panel).toContainText("Za pregled · 1");
    case "cm-add":return expect(panel.locator("#cm-caption")).toBeEditable();
    case "cm-frag":return expect(panel.locator("#cm-copy mark")).toBeVisible();
    case "cm-save-slide":return expect(panel.locator(".cm-slidebody h2")).toHaveText("Uvod");
    case "cm-present":
      await expect(panel.locator("#cm-stage")).toBeVisible();
      await expect(panel.locator("#cm-stage")).toContainText("Uvod");
      return expect(panel).not.toContainText("Privatne bilješke za pripremu");
    case "cm-leave":
      await expect(panel.locator("#cm-stage")).toHaveCount(0);
      return expect(panel.locator("[data-do=cm-present]")).toBeEnabled();
    default:assert.fail("Add a signed action check for "+step);
  }
}

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
  args:[...(rehearsal?["--disable-threaded-animation","--disable-extensions","--num-raster-threads=1","--disable-background-timer-throttling","--js-flags=--max-old-space-size=180"]:[]),"--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--disable-partial-raster","--disable-partial-swap","--disable-skia-runtime-opts","--font-render-hinting=none","--force-color-profile=srgb"]});
try {
  await run();
} catch (error) {
  console.error(error,errors);
  for (const p of browser.contexts().flatMap(c=>c.pages())) console.error((await p.locator("body").innerText({timeout:1000}).catch(()=>"")).slice(0,500));
  process.exitCode = 1;
} finally { await browser.close(); }

async function run(){
  const zip = await open(browser,true);
  await zip.goto(origin+prefix+"index.html");
  await zip.locator("#paper").waitFor();
  const capture=async (page,frame,name)=>{
    await frame.locator("body").evaluate(async ()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    return sha(await page.screenshot({path:resolve(out,name+".png"),caret:"hide",animations:"disabled"}));
  };
  if(process.env.COMPARE_SIGNED==="reference"){
    const { compareReference }=await import("./teacher-reference/compare.mjs");
    await compareReference(zip,out,capture,sha);
    assert.deepEqual(errors,[]);
    return;
  }
  const compareReplay = compareSteps && process.env.SIGNED_REFERENCE === "1";
  if (compareReplay) await zip.addStyleTag({ content: headerCss });
  const app = await open(browser,false);
  const model = await zip.evaluate(()=>D30.host.read());
  const actions = await zip.evaluate(()=>D30.entries.flatMap(({id,title,n})=>n.split(", ").map(v=>({id,title,n:+v}))).sort((a,b)=>a.n-b.n));
  assert.deepEqual(actions.map(a=>a.n),Array.from({length:60},(_,i)=>i+1));
  assert.equal(new Set(actions.map(x=>x.id)).size,49);
  const {live,state} = await mountTeacher(app,model);
  if (diagnostic) {
    // Diagnostic only. Feed the original ZIP renderer the test submission instead of
    // its sample project. Do not copy UI, saved notes, callbacks or permissions.
    const input=await live.locator("body").evaluate(()=>({work:D30.host.read(),anchor:D30.host.prepare()}));
    for (const k of ["host","title","version","teacher","canEdit","frozen"]) assert.equal(input.work[k],model[k]);
    await zip.evaluate(({work,anchor})=>{
      const read=D30.host.read.bind(D30.host);
      const prepare=D30.host.prepare.bind(D30.host);
      const {key,history,chapters,blocks,author,mentor,sources,rules,workTitles}=work;
      D30.host.read=()=>({...read(),key,history,chapters,blocks,author,mentor,sources,rules,workTitles,demo:false});
      D30.host.prepare=()=>{prepare();return {...anchor};};
    },input);
  }
  await zip.locator('[data-studio="home"]').first().click();
  if (comparePractice) {
    // Exercise the real entry point. The reference keeps its original data and code.
    await live.locator("[data-sys=teacher]").click();
    let practice;
    const before=state().revision;
    if(rehearsal){
      await live.locator("[data-sys=rehearse]").click();
      await app.getByRole("button",{name:"Pokreni vježbu"}).click();
      practice=app.frameLocator('iframe[title="Vježba na kopiji predaje"]');
      await expect(practice.locator(".d-role")).toHaveText("Nastavnik");
      const copy=await practice.locator("body").evaluate(()=>D30.host.read());
      assert.deepEqual(copy,await live.locator("body").evaluate(()=>D30.host.read()));
    }else{
      await live.getByRole("button",{name:"Ogledni rad s obje uloge"}).click();
      const launch=app.getByRole("link",{name:/Otvori svih 60 radnji/});
      await expect(launch).toHaveAttribute("href",prefix+"index.html?studio=home");
      [practice]=await Promise.all([app.context().waitForEvent("page"),launch.click()]);
      practice.on("pageerror",e=>errors.push(e.message));
      await expect(practice.locator(".d-role")).toHaveText("Nastavnik");
      assert.deepEqual(await practice.evaluate(()=>[window.opener===null,document.referrer,D30.host.read().demo]),[true,"",true]);
    }
    const owner=frame=>rehearsal&&frame===practice?app:frame;
    const pages=[zip,practice];
    // The sample uses the original field names on the reference side.
    const aliases={"d-send-start":"d-send-from","mn-mm-first":"mn-mm-from","mn-mr-first":"mn-mr-from"};
    const compareScreen=async (action,j)=>{
      const label=action.n+"-"+j;
      // Run the same timers in both documents, including transient notices.
      if(rehearsal)await Promise.all(pages.map(frame=>owner(frame).clock.fastForward(4000)));
      const [a,b]=await Promise.all(pages.map(async (page,i)=>{
        await owner(page).mouse.move(0,0);
        await page.locator(".d-toast").waitFor({state:"hidden",timeout:7000});
        const data=await page.locator(".d-content").evaluate(el=>[el.innerText,...[...el.querySelectorAll("input,textarea,select")].map(x=>[x.value,x.checked])]);
        return {data,hash:await capture(owner(page),page,label+(i?"-practice":"-zip"))};
      }));
      const record={...action,j,reference:a.hash,practice:b.hash,pixels:a.hash===b.hash,state:JSON.stringify(a.data)===JSON.stringify(b.data)};
      if(!record.pixels||!record.state)console.log("Difference",label,record.pixels,record.state);
      results.push(record);
      writeFileSync(resolve(out,"practice.json"),JSON.stringify({results,errors},null,2));
    };
    for(const action of actions){
      const n=action.n;
      await Promise.all(pages.map(page=>go(page,n,action)));
      await compareScreen(action,0);
      // The sample already contains index entries, method sections and advice.
      const setup={
        9:"src-add",14:"cc-hint-add",20:"cc-ready-add",21:"cc-ask",25:"cc-pair-add",
        37:"mn-parts",41:"mn-advice-new",42:"mn-new-proposal",45:"lit-cite-add",
      }[n];
      if(setup&&!rehearsal)await Promise.all(pages.map(page=>act(page,page,setup,actions)));
      for(const [index,step] of scenarios[n].entries()){
        // These commands exist only on a real review. Keep their signed checks separate.
        if(n===3||n===24||n===30||["assessment-info","blind-notice","ev-attach"].includes(step))continue;
        if(n===58&&(index===0||index===4)){
          await Promise.all(pages.map(page=>page.locator("[data-sys=role]").click()));
          for(const page of pages)await expect(page.locator(".d-role")).toHaveText(index?"Nastavnik":"Student");
        }
        const original=typeof step==="object"?Object.fromEntries(Object.entries(step).map(([k,v])=>[aliases[k]||k,v])):step;
        await Promise.all([act(zip,zip,original,actions),act(owner(practice),practice,step,actions)]);
        await compareScreen(action,index+1);
      }
      console.log(n,action.id,results.length);
    }
    if(rehearsal){
      await practice.locator(".d-x").click();
      await expect(app.locator('iframe[title="Vježba na kopiji predaje"]')).toHaveCount(0);
      assert.equal(state().revision,before);
    }else{
      await practice.close();
      await app.getByRole("button",{name:"Natrag u Studio"}).click();
    }
    await expect(live.getByRole("searchbox")).toBeVisible();
    assert.deepEqual(errors,[]);
    assert.equal(results.filter(x=>x.j===0).length,60);
    assert.equal(results.length,205);
    console.log("Practice",results.length,"matching",results.filter(x=>x.pixels&&x.state).length);
    assert(results.every(x=>x.pixels&&x.state));
  } else if (compareTables) {
    // Keep the seven cross-role checks out of the signed teacher parity totals.
    assert(process.env.STUDENT_DIST,"Set STUDENT_DIST to the original Student/dist");
    const student=await open(browser,true,resolve(process.env.STUDENT_DIST));
    try {
      await student.goto(origin+prefix+"index.html");
      await student.locator("#writing").waitFor();
      await student.keyboard.press("Control+k");
      await student.locator("#allTools [data-act=newWork]").click();
      await student.locator("#topic").fill(model.title);
      await student.locator("[data-act=startWork]").click();
      const passage=model.blocks.find(b=>b.text.includes("Među 60 studenata"));
      assert(passage);
      await student.locator("#writing > p").first().click();
      await student.keyboard.insertText(passage.text);
      await student.locator('[data-studio="home"]:visible').first().click();
      const original=await student.evaluate(()=>D30.host.read());
      assert.equal(original.teacher,false);
      assert.equal(original.frozen,false);
      assert.equal(original.demo,false);
      assert.deepEqual(original.blocks.filter(b=>b.text.trim()).map(b=>b.text),[passage.text]);
      const sides=[[app,live],[student,student]];
      const aliases={"ev-new-table":"ev-import","ev-confirm-table":"ev-confirm-import"};
      for (const n of [3,28]) {
        for(const [,frame] of sides)await go(frame,n,actions[n-1]);
        for(const [index,step] of scenarios[n].entries()){
          if(step==="ev-audit")break;
          const name="tables-"+n+"-"+(index+1);
          const hashes=[],grids=[];
          for(const [page,frame] of sides){
            const panel=frame.locator(".d-content");
            let before;
            if(step==="ev-attach"){
              const field=panel.locator("#ev-attach");
              before=await field.locator("option").filter({hasText:"Među 60 studenata"}).getAttribute("value");
              assert(before);
              await field.selectOption(before);
            }
            const control=frame===student && typeof step==="string" ? aliases[step]||step : step;
            await act(page,frame,control,actions);
            await verifyPrivateAction(panel,n,step,before);
            await frame.locator(".d-toast").waitFor({state:"hidden",timeout:6000});
            grids.push(await panel.locator(".ev-table tr").evaluateAll(rows=>
              rows.map(row=>Array.from(row.cells,cell=>cell.textContent.trim()))));
            hashes.push(await capture(page,frame,name+(frame===student?"-student":"-teacher")));
          }
          assert.deepEqual(grids[1],grids[0]);
          if(n===3 && index>0)assert.equal(grids[0][1][2],step==="ev-set-value"?"39":"38");
          results.push({n,j:index+1,step,rows:grids[0].length,teacher:hashes[0],student:hashes[1],equal:hashes[0]===hashes[1]});
        }
      }
      assert.equal(results.length,7);
      assert.deepEqual(errors,[]);
      writeFileSync(resolve(out,"cross-role-tables.json"),JSON.stringify({results,errors},null,2));
      console.log("Cross-role table checks",results.length,"pixel matches",results.filter(r=>r.equal).length);
    } finally {await student.close();}
  } else if (comparePreviews) {
    // The popup always holds a separate sample. Compare only to a fresh ZIP sample
    // in the same role, never to the signed submission or the teacher's private slides.
    const privateText={23:"Bilješka o prvom kriteriju.",38:scenarios[38][0]["mn-meaning"],41:scenarios[41][0]["mn-opt-b"]};
    for(const n of [13,23,26,38,41,58]){
      const action=actions[n-1];
      await go(live,n,action);
      if(n===23)await live.locator("#as-explain").fill(privateText[n]);
      if(privateText[n]){
        for(const item of scenarios[n])await act(app,live,item,actions);
        await expect.poll(()=>state().state).toContain(privateText[n]);
      }
      const step=n===26?"preview-role":n===58?"preview-slides":n===13?"preview-blind":"preview-student";
      const other=await open(browser,true);
      await other.goto(origin+prefix+"index.html?studio=home");
      await other.locator("[data-sys=role]").click();
      await expect(other.locator(".d-role")).toHaveText("Student");
      await other.locator(".d-toast").waitFor({state:"hidden",timeout:6000});
      await go(other,n,action);
      await other.mouse.move(0,0);
      await act(app,live,step,actions,{previewTool:action.id,inspectPreview:async demo=>{
        demo.on("pageerror",e=>errors.push(e.message));
        const sample=await demo.locator("body").innerText();
        for(const text of Object.values(privateText))assert(!sample.includes(text));
        const steps=[step,...(n===58?scenarios[58]:[])];
        for(const [j,item] of steps.entries()){
          if(j) await Promise.all([act(demo,demo,item,actions),act(other,other,item,actions)]);
          const [actual,reference]=await Promise.all([
            capture(demo,demo,n+"-"+j+"-app"),capture(other,other,n+"-"+j+"-zip"),
          ]);
          results.push({...action,j,step:item,actual,reference,equal:actual===reference});
          console.log(n,j,actual===reference?"equal":"different");
        }
      }});
      if(privateText[n])assert(state().state.includes(privateText[n]));
      await other.close();
    }
    writeFileSync(resolve(out,"previews.json"),JSON.stringify({results,errors},null,2));
    assert.deepEqual(errors,[]);
  } else if (compareSteps) {
    // Use the same submission model and the real control names on each side.
    // These are diagnostics. Never count an unavailable prototype action as a match.
    const aliases={"d-send-start":"d-send-from","mn-mm-first":"mn-mm-from","mn-mr-first":"mn-mr-from"};
    const appOnly=new Set(["assessment-info","blind-notice","cc-portfolio-open"]);
    // Check private review effects separately from the sample's student plan.
    const review=live.locator(".d-content");
    let hypothesis,finding;
    const checkSavedHypothesis=async ()=>{
      assert(hypothesis && finding && hypothesis!==finding);
      await expect(review.locator("[data-hypothesis]")).toHaveAttribute("data-hypothesis",hypothesis);
      await expect(review.locator("#rg-block")).toHaveValue(finding);
      await expect(review.locator("#rg-private")).toHaveValue(scenarios[24][2]["rg-private"]);
      await expect(review.locator("#rg-question")).toHaveValue("");
    };
    const menuOnly=new Set(["ev-new-table","rg-review-add"]);
    // Compare observable results across roles separately from screenshots.
    // The sample teacher is read-only. Never treat student actions as teacher UI.
    const teacherEffects=[];
    let comparedEffects=0;
    const tableEffect=async (frame,n,step,before)=>{
      const panel=frame.locator(".d-content");
      await verifyPrivateAction(panel,n,step,before);
      return panel.evaluate(el=>({
        name:el.querySelector("#ev-name")?.value??el.querySelector("#ev-set option:checked")?.textContent,
        raw:el.querySelector("#ev-raw")?.value,
        value:el.querySelector("#ev-value")?.value,
        rows:[...el.querySelectorAll(".ev-table tr")].map(row=>[...row.cells].map(cell=>cell.textContent)),
        marks:[...el.querySelectorAll(".ev-mark")].map(mark=>mark.textContent),
        attached:el.querySelector("[data-do=ev-detach]")?.dataset.pid,
      }));
    };
    // Optional source for the audit comparison. Only the original student
    // can import a table in the ZIP. Leave the private editing steps unpaired.
    const auditOnly=process.env.AUDIT_STUDENT_DIST;
    assert(!(auditOnly&&process.env.STUDENT_DIST),"Use just one student fixture per run");
    const prepareAudit=async ()=>{
      const student=await open(browser,true,resolve(auditOnly||process.env.STUDENT_DIST));
      try {
        await student.goto(origin+prefix+"index.html?studio=home");
        await student.locator(".d-role").waitFor();
        const work=await zip.evaluate(()=>D30.host.read());
        await student.evaluate(({blocks,chapters})=>{
          const read=D30.host.read.bind(D30.host);
          D30.host.read=()=>({...read(),blocks,chapters,demo:false});
        },work);
        await go(student,3,actions[2]);
        const aliases={"ev-new-table":"ev-import","ev-confirm-table":"ev-confirm-import"};
        await expect(student.locator(".d-role")).toHaveText("Student");
        await expect(live.locator(".d-role")).toHaveText("Nastavnik");
        assert.equal(teacherEffects.length,scenarios[3].length+1);
        const checked=[];
        for(const {n,j,step,effect} of teacherEffects){
          if(n===28)await go(student,28,actions[27]);
          const before=step==="ev-attach"?await student.locator("#ev-attach").inputValue():null;
          await act(student,student,aliases[step]||step,actions);
          const actual=await tableEffect(student,n,step,before);
          assert.deepEqual(actual,effect,"Student ZIP vs signed teacher: "+n+"-"+j);
          checked.push({n,j,step,effect});
        }
        writeFileSync(resolve(out,"table-cross-role.json"),JSON.stringify({
          reference:"student ZIP",actual:"signed teacher",checked,
        },null,2));
        comparedEffects=checked.length;
        console.log("Table effects across roles (not screenshot pairs)",checked.length);
        const data=await student.evaluate(()=>{
          const {sets,links}=D30.memory(D30.host.read().key).research;
          return {sets,links};
        });
        assert.equal(data.sets.length,1);
        assert.equal(data.links.length,1);
        assert.equal(data.links[0].token,"38");
        assert.equal(data.sets[0].rows[0][2],"39");
        // Only transfer the synthetic table and its anchors. Keep the
        // teacher's own terms, role, frozen state and controls untouched.
        await zip.evaluate(({sets,links})=>{
          const work=D30.host.read(),research=D30.memory(work.key).research;
          if(!work.teacher||!work.frozen||research.sets.length)throw Error("Unexpected teacher state");
          Object.assign(research,{sets,links});
        },data);
      } finally { await student.close(); }
    };
    // The sample teacher can present an existing slide, but only the sample
    // student can create it. Replay the same synthetic inputs through the ZIP UI.
    // The private creation steps remain unpaired, regardless of the presentation.
    const slideDraft=frame=>frame.locator(".cm-root").evaluate(root=>({
      source:root.querySelector("#cm-source").value,
      selection:root.querySelector("#cm-copy mark")?.textContent,
      theme:root.querySelector("#cm-theme").value,
      caption:root.querySelector("#cm-caption").value,
      notes:root.querySelector("#cm-notes").value,
    }));
    // A pixel difference alone cannot identify a missing action. Keep the
    // ordered controls from both panels, including repeats and disabled states.
    const controls=frame=>frame.locator(".d-content").evaluate(panel=>
      [...panel.querySelectorAll("button,input,textarea,select,a[href],summary")].filter(el=>
        el.getClientRects().length && getComputedStyle(el).visibility==="visible"
      ).map(el=>({
        tag:el.localName,key:el.dataset.do||el.dataset.sys||el.id,
        label:el.getAttribute("aria-label")||el.labels?.[0]?.querySelector("span")?.innerText||
          (el.matches("button,a,summary")?el.innerText.trim():el.placeholder),
        value:el.matches("input,textarea,select")?el.value:undefined,
        disabled:el.matches(":disabled"),checked:el.checked,
        pressed:el.getAttribute("aria-pressed"),
        expanded:el.matches("summary")?el.parentElement.open:undefined,
      }))
    );
    // Keep exact screenshots authoritative. Separately locate changes to shared
    // controls, including shifts caused by wrapping or an extra private action.
    const positions=frame=>frame.locator(".d-content").evaluate(panel=>{
      const seen=new Map(),boxes={};
      for(const el of panel.querySelectorAll("button,input,textarea,select,a[href],summary")){
        if(!el.getClientRects().length||getComputedStyle(el).visibility==="hidden")continue;
        const key=el.dataset.do||el.dataset.sys||el.id||el.name||el.localName;
        const ordinal=(seen.get(key)||0)+1;
        seen.set(key,ordinal);
        const {x,y,width,height}=el.getBoundingClientRect();
        boxes[key+"#"+ordinal]=[x,y,width,height];
      }
      return boxes;
    });
    // Record a second audit with the same attachment, without changing the
    // original baseline, the later desk contents or the signed work.
    const compareAttachedAudit=async record=>{
      const original=await zip.evaluateHandle(()=>{
        const {sets,links}=D30.memory(D30.host.read().key).research;
        return {sets,links};
      });
      try {
        await prepareAudit();
        await go(zip,28,actions[27]);
        await act(zip,zip,"ev-audit",actions);
        for(const f of [live,zip]){
          await expect(f.locator(".d-content")).toContainText("U tekstu je 38, a u tablici 39.");
        }
        const [actual,reference]=await Promise.all([
          capture(app,live,"28-2-attached-app"),capture(zip,zip,"28-2-attached-zip"),
        ]);
        const [a,b]=await Promise.all([positions(live),positions(zip)]);
        assert.equal(actual,record.endApp||record.app,"The application must still show the original audit");
        assert.deepEqual(a,b,"Audit control positions with the same attachment");
        assert.equal(actual,reference,"Audit screenshot with the same attachment");
        record.attachedAudit={actual,reference,positions:a};
      } finally {
        await zip.evaluate(saved=>{
          const research=D30.memory(D30.host.read().key).research;
          Object.assign(research,saved);
        },original);
        await original.dispose();
      }
    };
    // With equal inputs these actions should align exactly, including fractional
    // CSS pixels. A missing control must not pass as an empty intersection.
    const expectedControls=opts.viewport.width===400 ? {
      "16-2":["jump#2","removeVoice#1"],
      "60-1":["publish#1","cancel#1"], "60-2":["publish#1","cancel#1"],
      "60-3":["wt-jump#1"], "60-4":["wt-jump#1"],
    } : opts.viewport.width===1440 ? {
      "14-2":["cc-role#1"], "21-2":["cc-role#1"], "22-1":["cc-role#1"],
    } : {};
    const verifyAlignment=async record=>{
      const key=record.n+"-"+record.j;
      const required=expectedControls[key];
      if(!required)return;
      const [a,b]=await Promise.all([positions(live),positions(zip)]);
      for(const name of required)assert(a[name]&&b[name],key+" missing "+name);
      const shared=Object.keys(b).filter(name=>a[name]);
      for(const name of shared)assert.deepEqual(a[name],b[name],key+" "+name);
      record.aligned=shared.length;
    };
    const slideEffects=[];
    const slideEffect=async (frame,step)=>{
      if(step==="cm-save-slide")return frame.locator(".cm-slide").first().evaluate(slide=>({
        text:slide.innerText,theme:[...slide.classList].find(name=>name.startsWith("cm-theme-")),
      }));
      return slideDraft(frame);
    };
    const prepareSlides=async draft=>{
      assert(draft.source && draft.selection);
      assert.equal(draft.notes,scenarios[58][2]["cm-notes"]);
      const role=zip.locator("[data-sys=role]");
      await role.click();
      await expect(role).toHaveText("Student");
      for(const [index,item] of scenarios[58].slice(0,4).entries()){
        await act(zip,zip,item,actions);
        if(item==="cm-add"){
          // A redundant change event clears the initial whole-paragraph selection.
          const picker=zip.locator("#cm-source");
          if(await picker.inputValue()!==draft.source){
            await picker.selectOption(draft.source);
            if(await zip.locator("#cm-copy").textContent()===slideEffects[0].selection){
              await zip.locator("[data-do=cm-whole]").click();
            }
          }
        }
        assert.deepEqual(await slideEffect(zip,item),slideEffects[index],"Slide step "+(index+1));
      }
      assert.equal(slideEffects.length,4);
      writeFileSync(resolve(out,"slide-cross-role.json"),JSON.stringify(slideEffects,null,2));
      await role.click();
      await expect(role).toHaveText("Nastavnik");
      await expect(live.locator(".d-role")).toHaveText("Nastavnik");
      const slide=await live.locator(".cm-slide").first().innerText();
      assert(slide.includes("Uvod"));
      await expect(zip.locator(".cm-slide").first()).toHaveText(slide,{useInnerText:true});
      await Promise.all([live,zip].map(f=>f.locator(".d-toast").waitFor({state:"hidden",timeout:6000})));
    };
    zip.setDefaultTimeout(1800);
    for(const action of actions){
      await Promise.all([go(zip,action.n,action),go(live,action.n,action)]);
      let blocked=false,preparation;
      for(const [index,step] of scenarios[action.n].entries()){
        const j=index+1,record={...action,j,step};
        if(blocked&&action.n===28&&step==="ev-audit"&&await zip.locator("[data-do=ev-audit]").isVisible()){
          // Audit is available without the private attachment on the ZIP side.
          blocked=false;
          if(process.env.STUDENT_DIST){
            await prepareAudit();
            preparation="student-imported-table";
          } else preparation="audit-without-attachment";
        }
        if(blocked&&action.n===58&&step==="cm-present"){
          await prepareSlides(slideEffects[2]);
          for(const row of results.slice(-4))row.crossRole="student-created-slide";
          blocked=false;
          preparation="student-created-slide";
        }
        if(preparation)record.preparation=preparation;
        const runPrototype=async ()=>{
          if(blocked)return "previous";
          if(appOnly.has(step))return "app";
          if(action.n===58&&step==="cm-add"){
            await expect(zip.locator(".d-role")).toHaveText("Nastavnik");
            await expect(zip.locator("[data-do=cm-add]")).toHaveCount(0);
            await expect(zip.getByRole("button",{name:"Uredi kao student",exact:true})).toBeVisible();
            return "different-flow";
          }
          if(menuOnly.has(step))return "different-flow";
          const other=typeof step==="object" ? Object.fromEntries(
            Object.entries(step).map(([field,value])=>[aliases[field]||field,value])
          ) : step;
          try {
            await act(zip,zip,other,actions);
          } catch(error) {
            if(error.name!=="TimeoutError")throw error;
            record.why=String(error).slice(0,160);
            return "different-flow";
          }
        };
        const before=await privateTarget(review,step);
        const [,skip]=await Promise.all([act(app,live,step,actions),runPrototype()]);
        // The reference returns via the role button, the app via a separate dialog.
        // Compare both after the pointer has left those different controls.
        if(step==="preview-role")await Promise.all([app.mouse.move(0,0),zip.mouse.move(0,0)]);
        if(skip){
          if(action.n===58){
            await verifyPrivateAction(review,58,step);
            slideEffects.push(await slideEffect(live,step));
          }
          if(action.n===24){
            if(step==="rg-review-add"){
              hypothesis=await review.locator("#rg-block").inputValue();
              assert(hypothesis);
              await expect(review.locator(".rg-picked")).not.toBeEmpty();
            }else if(step==="rg-review-mark"){
              await expect(review.locator("[data-hypothesis]")).toHaveAttribute("data-hypothesis",hypothesis);
              await expect(review.locator("[data-do=rg-review-open][aria-pressed=true]")).toHaveAttribute("data-id",hypothesis);
            }else if(typeof step==="object"){
              finding=await review.locator("#rg-block").inputValue();
              await expect(review.locator(".rg-picked")).not.toBeEmpty();
              await expect(review.locator("#rg-question")).toHaveValue("");
            }else if(step==="rg-review-save")await checkSavedHypothesis();
          }
          record.status=skip;
          record.app=await capture(app,live,action.n+"-"+j+"-app");
          if(skip==="different-flow")blocked=true;
        }else{
          if(preparation){
            for(const f of [live,zip]){
              if(step==="ev-audit"){
                await expect(f.locator("#d30-title")).toHaveText("Dosljednost rada");
                if(preparation==="student-imported-table")await expect(f.locator(".d-content")).toContainText("U tekstu je 38, a u tablici 39.");
              }
              if(step==="cm-present"||step==="cm-leave"){
                await expect(f.locator(".cm-root")).not.toContainText(slideEffects[2].notes);
              }
              if(step==="cm-present")await expect(f.locator("#cm-stage")).toContainText("Uvod");
              if(step==="cm-leave")await expect(f.locator("#cm-stage")).toHaveCount(0);
            }
          }
          const pair=suffix=>Promise.all([
            capture(app,live,action.n+"-"+j+suffix+"-app"),
            capture(zip,zip,action.n+"-"+j+suffix+"-zip"),
          ]);
          const messages=await Promise.all([live,zip].map(f=>f.locator(".d-toast:visible").allTextContents()));
          [record.app,record.zip]=await pair("");
          record.status=record.immediate=record.app===record.zip?"equal":"different";
          if(messages.some(items=>items.length)){
            record.notices=messages;
            await Promise.all([live,zip].map(f=>f.locator(".d-toast").waitFor({state:"hidden",timeout:6000})));
            [record.endApp,record.endZip]=await pair("-end");
            record.status=record.endApp===record.endZip?"equal":"different";
          }
          if (compareReplay && ![13,26].includes(action.n) && step!=="preview" && step!=="cm-present") {
            const stem = action.n+"-"+j+(record.endApp?"-end":"");
            await zip.evaluate(insertReplay);
            record.withReplay = await capture(zip,zip,stem+"-with-replay");
            record.replayStatus = record.withReplay === (record.endApp || record.app) ? "equal" : "different";
          }
          if((record.replayStatus ?? record.status)==="different"){
            if(process.env.SIGNED_REFERENCE==="1"){
              const name=action.n+"-"+j;
              await Promise.all([app.mouse.move(0,0),zip.mouse.move(0,0)]);
              const copy=await zip.evaluate(snapshot);
              if(action.n===13){
                copy.code=(await live.locator(".as-index").innerText()).trim().split(/\s/)[0];
                assert.match(copy.code,/^R-[A-Z0-9]{4}$/);
              }
              [copy.actual,copy.original]=await pair("-neutral");
              writeFileSync(resolve(out,name+"-reference.json"),JSON.stringify(copy));
            }
            const [actual,reference]=await Promise.all([controls(live),controls(zip)]);
            record.controls={actual,reference};
            const [a,b]=await Promise.all([positions(live),positions(zip)]);
            const shared=Object.keys(a).filter(k=>Object.hasOwn(b,k));
            record.geometry={
              shared:shared.length,
              appOnly:Object.keys(a).filter(k=>!Object.hasOwn(b,k)),
              zipOnly:Object.keys(b).filter(k=>!Object.hasOwn(a,k)),
              moved:shared.filter(k=>a[k].some((v,i)=>v!==b[k][i]))
                .map(key=>({key,app:a[key],zip:b[key]})),
            };
          }
        }
        if (record.withReplay) await zip.locator(".qa-replay").evaluate(el=>el.remove());
        if(auditOnly){
          if(action.n===28&&step==="ev-audit")await compareAttachedAudit(record);
          await verifyAlignment(record);
        }
        if(action.n===3||step==="ev-attach"){
          teacherEffects.push({n:action.n,j,step,effect:await tableEffect(live,action.n,step,before)});
        }
        if(action.n===58&&step==="cm-leave"){
          // Check recovery separately, after the two presentation screenshots.
          await live.locator("[data-sys=teacher]").click();
          await live.getByRole("button",{name:"Uređivanje i bilješke"}).click();
          await live.locator("[data-do=cm-edit]").click();
          assert.deepEqual(await slideDraft(live),slideEffects[2]);
          await live.locator("[data-do=cm-cancel]").first().click();
        }
        if(action.n===24||action.n===13)await verifyPrivateAction(review,action.n,step,before,state);
        results.push(record);
        writeFileSync(resolve(out,"steps.json"),JSON.stringify({results,errors},null,2));
        console.log(action.n+"-"+j,action.id,record.status,record.replayStatus ?? "");
      }
    }
    assert.equal(results.length,Object.values(scenarios).flat().length);
    if(process.env.STUDENT_DIST&&[400,1440].includes(opts.viewport.width)){
      // Private labels may differ, but must not shift shared controls.
      for(const row of results){
        if(row.n===51)assert.equal(row.replayStatus ?? row.status,"equal","Desk step "+row.j);
        if((row.replayStatus ?? row.status)==="different"){
          assert.deepEqual(row.geometry.moved,[],"Shared control layout "+row.n+"-"+row.j);
        }
      }
    }
    // Reload only after capturing every tool, without reinitializing the fixture.
    await expect.poll(()=>state().state).toContain(scenarios[24][2]["rg-private"]);
    await app.reload();
    await app.getByRole("button",{name:"Studio",exact:true}).click();
    await live.getByRole("searchbox",{name:"Pretraži sve alate"}).waitFor();
    await go(live,9,actions[8]);
    await review.locator('[data-do="src-edit"]').first().click();
    const draftCaption="Privatni opis bez potvrde";
    await review.locator("#src-caption").fill(draftCaption);
    await review.locator("#src-kind").selectOption("graph");
    const [anchor]=await review.locator("#src-anchor").selectOption({index:1});
    await review.locator('[data-do="src-edit"]').first().click();
    await expect(review.locator("#src-caption")).toHaveValue(draftCaption);
    await review.locator("#src-number").selectOption("chapter");
    await review.locator("#src-filter").selectOption("table");
    await expect(review.locator("#src-caption")).toHaveValue(draftCaption);
    await expect(review.locator("#src-kind")).toHaveValue("graph");
    await expect(review.locator("#src-anchor")).toHaveValue(anchor);
    await review.locator('[data-do="src-stop"]').click();
    await review.locator("#src-filter").selectOption("all");
    await review.locator('[data-do="src-edit"]').first().click();
    await expect(review.locator("#src-caption")).toHaveValue(scenarios[9][0]["src-caption"]);
    await review.locator('[data-do="src-stop"]').click();
    assert(!state().state.includes(draftCaption));
    await go(live,24,actions[23]);
    await checkSavedHypothesis();
    await go(live,13,actions[12]);
    const blindEntry=review.locator(".as-entry").filter({hasText:scenarios[13][1]["as-blind-note"]});
    await expect(blindEntry).toHaveCount(1);
    await expect(blindEntry).toContainText("Nacrt");
    await expect(review.locator("#as-blind-note")).toHaveValue("");
    await go(live,19,actions[18]);
    const newExample=review.locator('[data-do=as-std-form][data-id=example]');
    await newExample.click();
    await review.locator("#as-example-kind").selectOption("problem");
    await review.locator("#as-example-text").fill("Nezavršeni primjer za doradu");
    await go(live,13,actions[12]);
    await go(live,19,actions[18]);
    await expect(review.locator("#as-example-kind")).toHaveValue("problem");
    await expect(review.locator("#as-example-text")).toHaveValue("Nezavršeni primjer za doradu");
    await review.locator("[data-do=as-std-cancel]").click();
    await newExample.click();
    await expect(review.locator("#as-example-text")).toHaveValue("");
    await review.locator("[data-do=as-std-cancel]").click();
    await go(live,29,actions[28]);
    await review.locator("#dcBody").fill("Nespremljena dorada kartice");
    await review.locator("[data-do=newCard]").click();
    await expect(review.locator("#dcBody")).toHaveValue("");
    await review.locator("#dcTitle").fill("Privremena kartica");
    await go(live,17,actions[16]);
    await review.locator("[data-tool=pin]").click();
    await review.locator("#dcPinText").fill("Privremena oznaka");
    await go(live,29,actions[28]);
    await expect(review.locator("#dcTitle")).toHaveValue("Privremena kartica");
    await review.locator("#dcCardPicker").selectOption({index:1});
    await expect(review.locator("#dcBody")).toHaveValue("Nespremljena dorada kartice");
    await go(live,17,actions[16]);
    await expect(review.locator("#dcPinText")).toHaveValue("Privremena oznaka");
    await go(live,58,actions[57]);
    await live.locator("[data-do=cm-edit]").click();
    assert.deepEqual(await slideDraft(live),slideEffects[2]);
    console.log("Verified private hypothesis, blind draft and slide after reload");
    assert.deepEqual(errors,[]);
    if(auditOnly||process.env.STUDENT_DIST)assert.equal(comparedEffects,scenarios[3].length+1);
    const pairs=results.filter(item=>item.immediate);
    console.log("Total",results.length,"paired",pairs.length,"equal immediately",
      pairs.filter(item=>item.immediate==="equal").length,"after notices",
      pairs.filter(item=>item.status==="equal").length,"unpaired",results.length-pairs.length);
  } else if (compare) {
    // Keep all account-specific controls visible. These are measurements, not
    // golden snapshots. Equal text does not imply equal permissions or data.
    const distinct = new Set();
    for (const action of actions) {
      if (distinct.has(action.id)) continue;
      distinct.add(action.id);
      await Promise.all([go(zip,action.n,action),go(live,action.n,action)]);
      if (action.n===30) await expect(live.locator(".d-content")).toContainText("Nema podijeljenih osvrta.");
      const capture = async (page, frame, label) => {
        await frame.locator(".d-content").evaluate(async () => {
          await document.fonts.ready;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        return sha(await page.screenshot({path:resolve(out,(diagnostic?"input-":"")+action.id+"-"+label+".png"),caret:"hide",animations:"disabled"}));
      };
      const [reference, actual] = await Promise.all([capture(zip,zip,"zip"),capture(app,live,"app")]);
      results.push({...action, reference, actual, equal:reference === actual});
    }
    writeFileSync(resolve(out,diagnostic?"same-input-comparison.json":"signed-comparison.json"),JSON.stringify({results,errors},null,2));
    console.log(diagnostic?"ZIP with submission data":"Original ZIP","Compared",results.length,"matching",results.filter(r=>r.equal).length,"page errors",errors.length);
    assert.equal(results.length,49);
    assert.deepEqual(errors,[]);
  } else {
    for (const action of actions) {
      await Promise.all([go(zip,action.n,action),go(live,action.n,action)]);
      assert.equal(await live.locator("[data-sys=release]").count(),0);
      if (action.n===60) {
        // Count synchronous frame messages before the parent can debounce or discard duplicates.
        const saves=await live.locator("body").evaluate(root=>{
          const host=D30.host;
          let writes=0;
          D30.host={...host,save:()=>{writes++}};
          try {
            const filter=index=>{
              const select=root.querySelector("#wt-phase");
              select.selectedIndex=index;
              select.dispatchEvent(new Event("change",{bubbles:true}));
            };
            filter(1);
            filter(0);
            root.querySelector(".wt-band [data-do=add]").click();
            root.querySelector(".wt-stage [data-do=cancel]").click();
            return writes;
          } finally { D30.host=host; }
        });
        assert.equal(saves,0,"Filtering or cancelling a passport entry must not save notes");
      }
      const [ref,actual] = await Promise.all([inventory(zip),inventory(live)]);
      const steps = [];
      const readState=()=>live.locator(".d-content").evaluate(el=>({
        html:el.innerHTML, inputs:[...el.querySelectorAll("input,textarea,select")].map(e=>[e.value,e.checked]),
      })).then(data=>sha(JSON.stringify(data)));
      const beforeHash=await readState();
      let changed=false;
      let missing;
      for(const step of scenarios[action.n]) {
        try {
          const panel=live.locator(".d-content");
          const before=await privateTarget(panel,step);
          await act(app,live,step,actions);
          await verifyPrivateAction(panel,action.n,step,before,state);
          changed ||= beforeHash!==await readState();
          steps.push(step);
        } catch (e) {
          missing = [step,String(e).slice(0,145)];
          break;
        }
      }
      const after=await inventory(live);
      if (action.n===30) assert.match(after.text,/Nema podijeljenih osvrta/);
      if (action.n===3 && !missing) await expect(live.locator(".d-content")).toContainText("38 → 39");
      if (action.n===28 && !missing) await expect(live.locator(".d-content")).toContainText("Za pregled · 1");

      results.push({...action,ref,actual,steps,missing,after,changed});
      console.log(action.n,action.id,steps.length,missing?JSON.stringify(missing):changed?"changed":"unchanged");
      writeFileSync(resolve(out,"interactions.json"),JSON.stringify({results,errors},null,2));
    }
    // Context commands keep their own labels and only appear in the relevant signed tools.
    const teacherMenu=live.locator("[data-sys=teacher]");
    for (const [n,cmd] of [[16,"sharedVoice"],[25,"cc-pair-open"],[26,"as-peer-assignment"],
                           [30,"cc-portfolio-open"],[34,"sc-evidence"],[48,"sc-evidence"]]) {
      await go(live,n,actions[n-1]);
      await teacherMenu.click();
      const command=live.locator("#d-teacher [data-do]");
      await expect(command).toHaveCount(1);
      await expect(command).toHaveAttribute("data-do",cmd);
      await expect(command).toBeVisible();
      if (n===16) {
        await command.click();
        const recordings=app.getByRole("dialog",{name:"Glasovne bilješke",exact:true});
        await expect(recordings).toContainText("Nema podijeljenih snimki.");
        await recordings.getByRole("button",{name:"Natrag u Studio"}).click();
        await expect(command).toBeFocused();
      }
      if (cmd==="sc-evidence") {
        await command.click();
        await expect(live.locator("#d30-title")).toHaveText(actions[27].title);
      } else {
        await command.press("Escape");
        await expect(teacherMenu).toBeFocused();
      }
    }
    // The projected review remains free of personal notes until the teacher opts back in.
    await go(live,58,actions[57]);
    await expect(live.locator(".d-content [data-do=cm-add]")).toHaveCount(0);
    await teacherMenu.click();
    await live.getByRole("button",{name:"Uređivanje i bilješke"}).click();
    await expect(live.locator(".d-content [data-do=cm-add]")).toHaveText("Dodaj slajd");
    await expect(live.locator("#d-teacher [data-do=cm-add]")).toHaveCount(0);
    console.log("Verified teacher menu entries, slide composer and return focus");
    // Check that a private exercise can prepare a comment without posting it.
    await go(live,55,actions[54]);
    const question="Što podupire ovu tvrdnju?";
    await live.locator("[data-do=cm-frag]").first().click();
    await live.locator("#cm-question").fill(question);
    await live.locator("[data-sys=teacher]").click();
    await live.locator("#d-teacher [data-do=cm-start]").click();
    const draft=app.getByRole("form",{name:"Novi komentar"}).getByRole("textbox",{name:"Novi komentar",exact:true});
    await expect(draft).toHaveValue(question, {timeout: 7000});
    console.log("Verified defence question in native draft");
    const audioPage = await open(browser,false);
    const audioHost = await mountTeacher(audioPage,model);
    await go(audioHost.live,16,actions[15]);
    const transcript = "Pripremi primjer uz ovaj odlomak.";
    await audioHost.live.locator("#dcTranscript").fill(transcript);
    await audioHost.live.locator("[data-do=sendAudio]").click();
    const pending = "Još nedovršena privatna bilješka.";
    const field = audioHost.live.locator("#dcTranscript");
    const paragraph = audioHost.live.locator("#dcParagraph");
    const initial = await paragraph.inputValue();
    const another = (await paragraph.locator("option").evaluateAll(opts => opts.map(opt => opt.value))).find(value=>value!==initial);
    assert(another);
    await field.fill(pending);
    await paragraph.selectOption(another);
    await expect(field).toHaveValue("");
    await paragraph.selectOption(initial);
    await expect(field).toHaveValue(pending);
    await audioHost.live.locator("[data-do=voiceActions]").click();
    await audioHost.live.locator("[data-do=prepareTranscript]").click();
    const textOnly = audioPage.getByRole("form",{name:"Novi komentar"}).getByRole("textbox",{name:"Novi komentar",exact:true});
    await expect(textOnly).toHaveValue(transcript, {timeout: 7000});
    console.log("Verified private transcript to unsent comment");
    await audioPage.close();
    console.log("Total",results.length,"coverage",results.filter(x=>x.steps.length&&!x.missing).length,"saves",state().revision);
    assert.deepEqual(errors,[]);
    assert.equal(results.filter(x=>x.missing||!x.steps.length).length,0);
    assert(results.every(x=>x.n===30 || x.changed));
    assert(state().revision>0);
    assert(state().state.includes("Nalaz o uzorku treba poduprijeti.") && state().state.includes("Privatne bilješke za pripremu"));
    console.log("Actions",results.reduce((n,r)=>n+r.steps.length,0));
    console.log("Unchanged",results.filter(x=>!x.changed).map(x=>x.n));
    console.log("Private note",state().state.includes("Nalaz o uzorku treba poduprijeti."),"Slide", state().state.includes("Privatne bilješke za pripremu"));
  }
}
