// ED-03 (NF2-P5, P2-2): one shortcut list. Ctrl+/, "?" outside the text and the Prikaz "Prečaci" item
// open the same dialog, and every row it shows is pressed here in the real editor: a row whose
// keys do nothing fails, and a new row without a probe fails too. Invented assignment, invented server.
import { createHash } from "node:crypto";

import { axe, hiddenFocus, setTheme, settle } from "./a11y/check";

import { SCREENS } from "./a11y/screens";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { generatedServer } from "./viz/server";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { shortcutListGroups, SHORTCUTS } from "../../../src/components/editor/commands/shortcut-definitions";
import { clickBarTool } from "./fixtures/bar-tool";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d2f";
const SCOPE = "b".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim parkovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  // The Komentari card asks for its list before it opens a new comment (Mod+Alt+M); an empty list is a ready card.
  await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: [] } }));
  // evidence/open: the shared fake answers with the contract's own opened work (fixtures/test).
}

// ED-T2: the numbered item and the link mark exist in the v4 document only, so their rows are pressed in a v4 work:
// the generated server answers the student's work, and evidence/open the shared v4 fixture, as in editor-table-bar.spec.ts.
// The jump rows start from that work's table (ED-POB-128).
const V4_ROWS = new Set(SHORTCUTS.filter((row) => row.v4 || row.id.startsWith("jump")).map(({ id }) => id));
const V4_PATH = `/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

async function serverV4(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ headers: { "ductura-underline": "v4" }, json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
}

async function openEditor(page: Page, path = PATH, v4 = false) {
  if (v4) await serverV4(page);
  else await server(page);
  await page.goto(v4 ? V4_PATH : path);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  // At 390 px the guide panel lies over the text; the keyboard reaches the editor anyway.
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  return editor;
}

const list = (page: Page) => page.getByRole("dialog", { name: "Prečaci" });

type Probe = (page: Page) => Promise<void>;

/** One probe per row: it presses the row's keys and checks what they do. */
const PROBES: Record<string, Probe> = {
  undo: async (page) => {
    await page.keyboard.type("Sintetičnaponišti");
    await page.keyboard.press("Control+Z");
    await expect(page.locator(".ProseMirror")).not.toContainText("Sintetičnaponišti");
  },
  redo: async (page) => {
    await page.keyboard.type("Sintetičnaponovi");
    await page.keyboard.press("Control+Z");
    await expect(page.locator(".ProseMirror")).not.toContainText("Sintetičnaponovi");
    await page.keyboard.press("Control+Y");
    await expect(page.locator(".ProseMirror")).toContainText("Sintetičnaponovi");
  },
  bold: async (page) => {
    await page.keyboard.press("Control+B");
    await page.keyboard.type("Debelo");
    await expect(page.locator(".ProseMirror strong", { hasText: "Debelo" })).toBeVisible();
  },
  italic: async (page) => {
    await page.keyboard.press("Control+I");
    await page.keyboard.type("Koso");
    await expect(page.locator(".ProseMirror em", { hasText: "Koso" })).toBeVisible();
  },
  pastePlain: async (page) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() => navigator.clipboard.write([new ClipboardItem({
      "text/html": new Blob(["<p><strong>ZalijepljenoObično</strong></p>"], { type: "text/html" }),
      "text/plain": new Blob(["ZalijepljenoObično"], { type: "text/plain" }),
    })]));
    await page.keyboard.press("Control+Shift+V");
    await expect(page.locator(".ProseMirror")).toContainText("ZalijepljenoObično");
    await expect(page.locator(".ProseMirror strong", { hasText: "ZalijepljenoObično" })).toHaveCount(0);
  },
  underline: async (page) => {
    await page.keyboard.press("Control+/");
    await expect(list(page).getByText("Podcrtano", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+U");
    await page.keyboard.type("PodcrtaniPrimjer");
    await expect(page.locator(".ProseMirror u", { hasText: "PodcrtaniPrimjer" })).toBeVisible();
  },
  heading1: async (page) => heading(page, 1),
  heading2: async (page) => heading(page, 2),
  heading3: async (page) => heading(page, 3),
  bulletList: async (page) => {
    await page.keyboard.type("Ogledna stavka");
    await page.keyboard.press("Control+Shift+8");
    await expect(page.locator('.ProseMirror [data-block="bullet-item"]', { hasText: "Ogledna stavka" })).toBeVisible();
  },
  numberedList: async (page) => {
    await page.keyboard.type("Sintetični korak");
    await page.keyboard.press("Control+Shift+7");
    await expect(page.locator('.ProseMirror [data-block="ordered-item"]', { hasText: "Sintetični korak" })).toBeVisible();
  },
  quote: async (page) => {
    await page.keyboard.type("Ogledni citat");
    await page.keyboard.press("Control+Shift+9");
    await expect(page.locator('.ProseMirror [data-block="quote"]', { hasText: "Ogledni citat" })).toBeVisible();
  },
  link: async (page) => {
    await page.keyboard.type("Sintetična poveznica");
    await page.keyboard.press("Shift+Home");
    await page.keyboard.press("Control+Shift+K");
    await expect(page.getByRole("dialog", { name: "Poveznica" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Poveznica" })).toHaveCount(0);
  },
  pageBreak: async (page) => {
    await page.keyboard.type("Na staroj stranici");
    await page.keyboard.press("Control+Enter");
    await page.keyboard.type("Na novoj stranici");
    await expect(page.locator('.ProseMirror [data-atom="pageBreak"] ~ p', { hasText: "Na novoj stranici" })).toBeVisible();
  },
  paragraph: async (page) => {
    await page.keyboard.type("Natrag u odlomak");
    await page.keyboard.press("Control+Alt+2");
    await expect(page.locator(".ProseMirror h2", { hasText: "Natrag u odlomak" })).toBeVisible();
    await page.keyboard.press("Control+Alt+0");
    await expect(page.locator(".ProseMirror p", { hasText: "Natrag u odlomak" })).toBeVisible();
  },
  palette: async (page) => {
    await page.keyboard.press("Control+K");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await page.keyboard.press("Escape");
  },
  find: async (page) => {
    await page.keyboard.press("Control+F");
    await expect(page.locator("input[type='search']:focus")).toHaveCount(1);
  },
  toolbar: async (page) => {
    const toolbar = page.locator('[data-student-tools] [role="toolbar"]');
    const tabStop = toolbar.locator('[tabindex="0"]:enabled');
    await expect(tabStop).toBeVisible();
    await page.keyboard.press("Alt+F10");
    await expect(tabStop).toBeFocused();
  },
  jumpBack: async (page) => {
    await jumpFromTable(page);
    await page.keyboard.press("Alt+ArrowLeft");
    await expect(page.locator('.ProseMirror [data-atom="table"].ProseMirror-selectednode')).toHaveCount(1);
  },
  jumpForward: async (page) => {
    await jumpFromTable(page);
    await page.keyboard.press("Alt+ArrowLeft");
    await expect(page.locator('.ProseMirror [data-atom="table"].ProseMirror-selectednode')).toHaveCount(1);
    await page.keyboard.press("Alt+ArrowRight");
    await expect(page.locator('.ProseMirror [data-atom="table"].ProseMirror-selectednode')).toHaveCount(0);
  },
  focus: async (page) => {
    await page.keyboard.press("Control+.");
    await expect(page.locator('[data-focus="true"]')).toHaveCount(1);
    await page.keyboard.press("Control+.");
    await expect(page.locator('[data-focus="true"]')).toHaveCount(0);
  },
  // ED-OGL-20-RUCNA-KOPIJA: Ctrl+S asks for "Ručna kopija" (work.checkpoints.post) once the tab's changes are on the
  // server. This invented server never confirms a change, so the key says no copy was made and asks nothing; the
  // copy itself is pressed against a server that signs receipts in editor-otpornost.spec.ts.
  manualCopy: async (page) => {
    const asked: unknown[] = [];
    await page.route("**/api/v1/works/*/checkpoints", (route) => {
      asked.push(route.request().postDataJSON());
      return route.fulfill({ json: { outcome: "saved", revision: 1 } });
    });
    await page.keyboard.type("Sintetična ručna kopija");
    await page.keyboard.press("Control+s");
    await expect(page.getByText("Kopija nije napravljena jer najnovije izmjene još nisu na poslužitelju.", { exact: false }))
      .toBeVisible({ timeout: 15_000 });
    expect(asked).toEqual([]);
  },
  // ED-112: Ctrl+\ hides the structure and shows it again, read from its button's state.
  outline: async (page) => {
    const toggle = page.locator('[data-editor-chrome] button[data-side-toggle="left"]');
    const before = await toggle.getAttribute("aria-expanded");
    await page.keyboard.press("Control+\\");
    await expect(toggle).not.toHaveAttribute("aria-expanded", before!);
    await page.keyboard.press("Control+\\");
    await expect(toggle).toHaveAttribute("aria-expanded", before!);
  },
  // ED-PANEL-PREKIDAC: Ctrl+Shift+\ hides the side panel and shows it again, read from its button's state.
  "side-panel": async (page) => {
    const toggle = page.locator('[data-editor-chrome] button[data-side-toggle="right"]');
    const before = await toggle.getAttribute("aria-expanded");
    await page.keyboard.press("Control+Shift+\\");
    await expect(toggle).not.toHaveAttribute("aria-expanded", before!);
    await page.keyboard.press("Control+Shift+\\");
    await expect(toggle).toHaveAttribute("aria-expanded", before!);
  },
  // ED-33 (P2-2): Alt+↑/↓ swaps the sentence with its neighbour, Alt+Shift+↑/↓ the chapter.
  moveSentence: async (page) => {
    const paragraph = page.locator(".ProseMirror p", { hasText: "Sintetična prva." });
    await page.keyboard.type("Sintetična prva. Sintetična druga.");
    await page.keyboard.press("Alt+ArrowUp");
    await expect(paragraph).toHaveText("Sintetična druga. Sintetična prva.");
    await page.keyboard.press("Alt+ArrowDown");
    await expect(paragraph).toHaveText("Sintetična prva. Sintetična druga.");
  },
  moveChapter: async (page) => {
    const order = () => page.locator(".ProseMirror h2").filter({ hasText: /Sintetično (prvo|drugo) poglavlje/ }).allInnerTexts();
    for (const name of ["Sintetično prvo poglavlje", "Sintetično drugo poglavlje"]) {
      await page.keyboard.type(name);
      await page.keyboard.press("Control+Alt+2");
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Tekst poglavlja.");
      await page.keyboard.press("Enter");
    }
    // The cursor is in the second chapter; Alt+Shift+↑ puts that chapter before the first.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Alt+Shift+ArrowUp");
    await expect.poll(async () => (await order()).map((t) => t.replace(/^[\d.\s]+/, ""))).toEqual(["Sintetično drugo poglavlje", "Sintetično prvo poglavlje"]);
  },
  // ED-CIJELI (more2.js ctxMenu): Shift+F10 opens the right-click menu at the caret, from the keyboard.
  contextMenu: async (page) => {
    await page.keyboard.type("Sintetični izbornik");
    await page.keyboard.press("Shift+F10");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
  },
  // ED-CIJELI (text2.js t2Clean): Ctrl+Alt+H switches "Čisti tekst" on and off, read from the page's attribute.
  cleanText: async (page) => {
    const state = () => page.evaluate(() => document.documentElement.getAttribute("data-clean-text"));
    const before = await state();
    await page.keyboard.press("Control+Alt+h");
    await expect.poll(state).not.toBe(before);
    await page.keyboard.press("Control+Alt+h");
    await expect.poll(state).toBe(before ?? "off");
  },
  // ED-POB-60: Alt+Shift+P pauses and resumes a running reading. The synthesiser is a stand-in: CI has no voice.
  readPause: async (page) => {
    await page.evaluate(() => {
      const synth = { speak() {}, cancel() {}, pause() {}, resume() {}, getVoices: () => [{ lang: "hr-HR", name: "Ogledni", voiceURI: "ogledni", localService: true }] };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: synth });
      Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: class {} });
    });
    await page.keyboard.type("Sintetična rečenica za čitanje.");
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: "Pretraži naredbe" }).fill("Čitaj naglas");
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Čitanje naglas" });
    await dialog.getByRole("button", { name: "Čitaj cijeli rad" }).click();
    const status = page.locator("[data-read-aloud-status]");
    await expect(status).not.toBeEmpty();
    const reading = (await status.textContent())!;
    await page.keyboard.press("Alt+Shift+P");
    await expect(status).not.toHaveText(reading);
    await page.keyboard.press("Alt+Shift+P");
    await expect(status).toHaveText(reading);
  },
  // ED-93: Ctrl+Alt+M on a selection opens the Komentari panel's "Novi komentar" dialog (toolbar/comment-key.ts,
  // comments/CommentsPanel.tsx: title t.newTitle, field t.newText).
  comment: async (page) => {
    await page.keyboard.type("Sintetični komentirani tekst");
    await page.keyboard.press("Shift+Home");
    await page.keyboard.press("Control+Alt+m");
    const dialog = page.getByRole("dialog", { name: "Novi komentar" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "Tekst komentara" })).toBeVisible();
  },
  // "@" offers the student's sources, "/" the commands of the text (the grey ones say why).
  citeKey: async (page) => {
    await page.keyboard.type("@");
    // TriggerPopover marks the text while its menu is open (aria-autocomplete, aria-controls) and shows either the
    // sources' listbox or, with none, the "no sources" status.
    await expect(page.locator('.ProseMirror[aria-autocomplete="list"]')).toHaveCount(1);
    const list = await page.locator('.ProseMirror[aria-autocomplete="list"]').getAttribute("aria-controls");
    expect(list).toBeTruthy();
    // With sources the id is the listbox; with none the menu shows the status line instead.
    await expect(page.locator(`[id="${list}"]:visible, p[role='status']:visible`).filter({ hasText: /\S/ }).first()).toBeVisible();
  },
  // ED-105: ":14" and a space right after a citation put the page into the citation. This server's work has no source,
  // so there is no citation to type after; the behaviour itself (the page into `locator`, ":14" out of the text, the
  // en dash, the characters that end it) is pressed through the real extension set in
  // packages/editor-core/src/editor/citation-page.test.ts. Here the row is checked to stand in the list, as the others.
  citePage: async (page) => {
    await page.keyboard.press("Control+/");
    await expect(list(page).getByText("Stranica u navodu, odmah iza navoda")).toBeVisible();
    await expect(list(page)).toContainText(":14 pa razmak");
    await page.keyboard.press("Escape");
    await expect(list(page)).toHaveCount(0);
  },
  // ED-KRUG-01: a right click on selected text opens the ring of tools and keeps the selection; Shift+F10 then
  // still opens the menu with the comment item (ED-CIJELI, TextMenu).
  rightClick: async (page) => {
    await page.keyboard.type("Sintetični označeni tekst");
    await page.keyboard.press("Shift+Home");
    await page.locator(".ProseMirror p").last().click({ button: "right" });
    await expect(page.locator("[data-editor-ring] [role=menu]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    expect(await page.evaluate(() => getSelection()?.toString())).toBe("Sintetični označeni tekst");
    await page.keyboard.press("Shift+F10");
    await expect(page.getByRole("menu")).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /Komentar/ }).first()).toBeVisible();
    await page.keyboard.press("Escape");
  },
  blockRing: async (page) => {
    await page.keyboard.type("Sintetični odlomak");
    await page.keyboard.press("Control+Alt+Enter");
    const ring = page.locator("[data-editor-ring] [role=menu]");
    await expect(ring.getByRole("menuitem", { name: "Udvostruči" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(ring).toBeHidden();
  },
  slashKey: async (page) => {
    await page.keyboard.type("/");
    await expect(page.locator('div[role="option"]').first()).toBeVisible(); // not the hidden <option> of the block-style select
  },
  shortcuts: async (page) => {
    await page.keyboard.press("Control+/");
    await expect(list(page)).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(1);
  },
  close: async (page) => {
    await page.keyboard.press("Control+/");
    await expect(list(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list(page)).toHaveCount(0);
  },
};

/** ED-POB-128: from the table's caption to the sentence that mentions it. */
async function jumpFromTable(page: Page) {
  await page.keyboard.type("Podatke daje tablica 1.");
  await page.locator('.ProseMirror [data-atom="table"] [data-row="0"][data-col="0"]').first().click();
  await page.getByRole("button", { name: "Naslov i izvor", exact: true }).click();
  await page.locator("[data-caption-mentions] button").first().click();
  await expect(page.locator("[data-caption-mentions]")).toHaveCount(0);
}

async function heading(page: Page, level: 1 | 2 | 3) {
  const text = `Naslov razine ${level}`;
  await page.keyboard.type(text);
  await page.keyboard.press(`Control+Alt+${level}`);
  await expect(page.locator(`.ProseMirror h${level}`, { hasText: text })).toBeVisible();
}

test("every row of the list has a probe, and no probe is for a row that is gone", () => {
  expect(Object.keys(PROBES).sort()).toEqual(SHORTCUTS.map(({ id }) => id).sort());
});

for (const { id, label, keys } of SHORTCUTS) {
  test(`the row "${label}" (${keys}) does what the list says`, async ({ page }) => {
    await openEditor(page, PATH, V4_ROWS.has(id));
    await PROBES[id]!(page);
  });
}

test("Lab S12: moves past the abbreviation and decimal, with separate undo and redo", {
  tag: "@ductura-lab-sentence-move",
}, async ({ page }) => {
  const editor = await openEditor(page, PATH);
  const paragraph = editor.locator("p").last();
  const first = "Rezultat je npr. dobar.";
  const second = "Vrijednost je 3.14.";
  const third = "Slijedi zaključak.";
  const original = [first, second, third].join(" ");
  const moved = [first, third, second].join(" ");

  await page.keyboard.insertText(original);
  await expect(paragraph).toHaveText(original);
  await page.keyboard.press("Alt+ArrowUp");
  await expect(paragraph).toHaveText(moved);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(paragraph).toHaveText(original);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(paragraph).toHaveText(moved);
  await page.keyboard.press("Alt+ArrowDown");
  await expect(paragraph).toHaveText(original);
});

test("Lab S13: moves a formatted quotation with its citation past initials and a date", {
  tag: "@ductura-lab-sentence-move",
}, async ({ page }) => {
  const editor = await openEditor(page, PATH);
  const paragraph = editor.locator("p").last();
  const first = "Prof. dr. sc. A. B. Čičak pisao je 12. 3. 2024.";
  const quote = "„Zašto?”";
  const citation = "(Žunić, 2023, str. 14).";
  const second = quote + " " + citation;

  await page.keyboard.insertText(first + " " + second);
  await expect(paragraph).toHaveText(first + " " + second);
  await paragraph.evaluate((element, { from, to }) => {
    const point = (offset: number) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const length = node.textContent!.length;
        if (offset <= length) return { node, offset };
        offset -= length;
      }
      throw new Error("The quotation's text offset is outside the paragraph");
    };
    const start = point(from);
    const end = point(to);
    window.getSelection()!.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
  }, { from: first.length + 1, to: first.length + 1 + quote.length });
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(quote);
  await page.keyboard.press("ControlOrMeta+b");
  await expect(paragraph.locator("strong")).toHaveText(quote);
  await page.keyboard.press("Control+End");
  await expect(editor).toBeFocused();
  await expect.poll(() => paragraph.evaluate((element) => {
    const selection = window.getSelection();
    if (!selection?.isCollapsed || !element.contains(selection.anchorNode)) return null;
    const beforeCaret = document.createRange();
    beforeCaret.selectNodeContents(element);
    beforeCaret.setEnd(selection.anchorNode!, selection.anchorOffset);
    return beforeCaret.toString();
  })).toBe(first + " " + second);
  expect(await paragraph.locator("strong").textContent()).toBe(quote);
  const blockId = await paragraph.getAttribute("data-node-id");
  expect(blockId).toBeTruthy();

  await page.keyboard.press("Alt+ArrowUp");
  await expect(paragraph).toHaveText(second + " " + first);
  await expect(paragraph.locator("strong")).toHaveText(quote);
  await expect(paragraph).toHaveAttribute("data-node-id", blockId!);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(paragraph).toHaveText(first + " " + second);
  await expect(paragraph.locator("strong")).toHaveText(quote);
  await expect(paragraph).toHaveAttribute("data-node-id", blockId!);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(paragraph).toHaveText(second + " " + first);
  await expect(paragraph.locator("strong")).toHaveText(quote);
  await expect(paragraph).toHaveAttribute("data-node-id", blockId!);
});

test("Ctrl+/, ? and the Prikaz Prečaci item open the same one list, with the rows of the one definition", async ({ page }) => {
  await openEditor(page);
  // This work opens in the v1 document, so the v4-only rows (ED-T2) are not shown.
  const rows = shortcutListGroups(true, false, false).flatMap(({ items }) => items.map(({ label }) => label));

  await page.keyboard.press("Control+/");
  await expect(list(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  const fromKeys = await list(page).locator("li").allInnerTexts();
  await page.keyboard.press("Escape");

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("?");
  await expect(list(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.press("Escape");

  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /^Prečaci/ }).click();
  await expect(list(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  expect(await list(page).locator("li").allInnerTexts()).toEqual(fromKeys);
  for (const label of rows) await expect(list(page).getByText(label, { exact: true }).first()).toBeVisible(); // the comment stands in the list twice (Ctrl+Alt+M and right click)
  await page.keyboard.press("Escape");
  await expect(list(page)).toHaveCount(0);
});

// POST-WEB-PRECACI-EDITOR: the person's settings reach the editor's keys and its list.
test("switched-off shortcuts do not fire in the editor, and the list shows only what still does", async ({ page }) => {
  await page.route("**/api/v1/settings/personal", (route) => route.fulfill({ json: { values: [
    { key: "shortcuts.enabled", value: false, source: "personal", bound: null, updatedAt: "2026-12-01T10:00:00.000Z" },
  ] } }));
  const answered = page.waitForResponse("**/api/v1/settings/personal");
  await openEditor(page);
  await (await answered).finished();
  // Checked after every key: a second key can close what the first one opened.
  for (const keys of ["Control+K", "Control+/", "?"]) {
    if (keys === "?") await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press(keys);
    await expect(page.getByRole("dialog"), keys).toHaveCount(0);
  }
  await page.keyboard.press("Control+.");
  await expect(page.locator('[data-focus="true"]')).toHaveCount(0);

  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /^Prečaci/ }).click();
  await expect(list(page).getByText("Podebljano", { exact: true })).toBeVisible();
  await expect(list(page).getByText("Način fokusa", { exact: true })).toHaveCount(0);
  await expect(list(page).getByText("Ovaj popis", { exact: true })).toHaveCount(0);
});

test("the palette's Prečaci opens the same list", async ({ page }) => {
  await openEditor(page);
  await page.keyboard.press("Control+K");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.type("Prečaci");
  await page.keyboard.press("Enter");
  await expect(list(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

test("a grey / command says why: nije u pilotu", async ({ page }) => {
  await openEditor(page);
  await page.keyboard.type("/");
  const grey = page.getByRole("option", { disabled: true }).first();
  await expect(grey).toBeVisible();
  await expect(grey).toContainText("nije u pilotu");
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`a11y: ${width} px, ${theme}: the list passes axe, no overflow, focus visible`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await setTheme(page, theme);
      await openEditor(page);
      await page.keyboard.press("Control+/");
      await expect(list(page)).toBeVisible();
      await settle(page);
      await axe(page, test.info(), `prečaci ${width} ${theme}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
      await page.keyboard.press("Tab");
      expect(await hiddenFocus(page)).toEqual([]);
    });
  }
}

test.describe("Numbered lists in a v4 work", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("320: Svi alati turns a paragraph into a numbered item and back by touch", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    const editor = await openEditor(page, PATH, true);
    const text = "Prvi pokusni korak";
    await page.keyboard.insertText(text);
    const toggle = async () => {
      await page.locator('[data-student-dock=""]').getByRole("button", { name: "Svi alati" }).tap();
      const palette = page.getByRole("dialog", { name: "Svi alati", exact: true });
      await palette.getByRole("combobox", { name: "Pretraži naredbe" }).fill("Numerirani popis");
      const option = palette.getByRole("option", { name: /^Numerirani popis/ });
      await expect(option).toBeInViewport();
      await option.tap();
      await palette.locator("[data-pick-run]").tap();
      await expect(palette).toBeHidden();
      await expect(editor).toBeFocused();
    };
    const item = editor.locator('[data-block="ordered-item"]').filter({ hasText: text });
    await toggle();
    await expect(item).toBeVisible();
    await toggle();
    await expect(item).toHaveCount(0);
    await expect(editor.locator("p").filter({ hasText: text })).toBeVisible();
  });
});
