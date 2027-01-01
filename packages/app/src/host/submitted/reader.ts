// The script of the submitted work's prototype (ductura/.github, prototipovi/editor-nastavnik-predano/dist/predaja/reader.js;
// commit 35b3386b2b6656383099b9cffdf5d4da3e7bc539; the untouched original is in docs/uzori/predani-rad). The functions keep their names and order, so the two can be read
// side by side. Only the joints differ: the data comes from the caller instead of a sample, the text of a paragraph from
// our engine, and what belongs to one role only (review, private notes, letter) is given in `parts`, as student.js does it.
// Every value from the server goes through esc() or textContent, and nothing is kept in globals or in localStorage.
import { sentenceLink, sentenceReturn } from "../shared/replay-entry/entry";
import { sentenceRanges } from "../teacher/n09/sentence-history";
import { GLYPHS, type Glyph } from "./glyphs";
import { placesOf, changed, counted, esc, quoted, shortDate, timeOf, diffMarkup, words, type Anchor, type ReaderComment, type ReaderData, type ReaderMark } from "./reader-model";

export type Mode = "read" | "diff" | "receipt";
export type Look = { paper: "light" | "dark"; sans: boolean; size: number };
export type Theme = "light" | "dark";

/** What the script asks of the application. An absent one takes its control away. */
export type Ports = {
  readonly replayPath?: string | undefined;
  /** Our engine's own rendering of a paragraph. It must keep the paragraph's text, which the marks and quotes count on. */
  readonly fill?: (paragraph: HTMLElement, id: string) => void;
  /** What holds a block; a paragraph without it. What our engine adds to the author's text is marked `data-atom` and not counted. */
  readonly tag?: (id: string) => "p" | "h3" | "div";
  readonly theme?: { readonly get: () => Theme; readonly set: (theme: Theme) => void };
  readonly look?: Partial<Look>;
  readonly onLook?: (look: Look) => void;
  readonly onReceipt?: () => void;
  readonly onText?: () => void;
  /** The place under "O predaji" for what the application adds to it; null when that reading closes. Each drawing gives a new one. */
  readonly onReceiptShown?: (place: HTMLElement | null) => void;
  /** An older version is about to be compared and its text is not in the data yet. */
  readonly onVersion?: (revision: number) => void;
  /** Saves the place to go on from (null removes it) and tells whether it was saved. Without it the bookmark is not offered. */
  readonly onPlace?: (block: string | null) => Promise<boolean>;
};

type Tab = readonly [id: string, label: string, icon: Glyph, count?: number];
/** What a role may replace. Each returns markup, so a value in it must have gone through `kit.esc`. */
export type Parts = {
  tabs: () => readonly Tab[];
  mainAction: () => string;
  para: (id: string) => string;
  beforeSheet: () => string;
  endChapter: (i: number) => string;
  /** Beside a chapter's heading. */
  chapterTools: (i: number) => string;
  /** The role's own marks in a paragraph. */
  marks: (id: string) => readonly ReaderMark[];
  /** Before the search in the bar of the whole work. */
  barTools: () => string;
  /** Beside a chapter in the contents, and under them. */
  tocTools: (i: number) => string;
  tocFoot: () => string;
  receiptCard: () => string;
  commentBox: (c: ReaderComment) => string;
  /** Beside "U radu" under a comment. */
  commentTools: (c: ReaderComment) => string;
  /** A key pressed while reading, outside a field; true when the role has used it. */
  key: (key: string, back: boolean) => boolean;
  /** Under the text of a comment. */
  commentNote: (c: ReaderComment) => string;
  panelBody: () => string;
  /** The tabs over the panel; the student's prototype leaves them out while the submission is open. */
  pills: () => string;
  foot: () => string;
  /** The buttons over a selection; none leaves the selection alone. */
  selectionTools: () => string;
  atBlock: (id: string) => void;
  /** Among the readings in the menu, and under everything in it. */
  menuFirst: () => string;
  menuOptions: () => string;
  downloadOptions: () => string;
  perform: (action: string, key: string, value: string) => void;
  /** Typing in a field the role put into a dialog. */
  input: (field: HTMLInputElement | HTMLTextAreaElement) => void;
};
export type Reader = ReturnType<typeof createReader>;

// The prototype's page body. Its <main> is a section here, because the page around it already has one.
const SKELETON = `<a class="skip" href="#material">Na rad</a>
<div id="folio">
<header id="mast"></header>
<div id="spread">
<section id="reading" aria-label="Predani rad"><div id="bar"></div>
<p id="standing" role="status"></p>
<div id="flow" tabindex="0" role="region" aria-label="Čitanje rada"><article id="material" tabindex="-1"></article></div>
</section>
<button type="button" id="veil" aria-label="Zatvori bočni pregled" data-act="hideAside" hidden></button>
<aside id="rail"></aside>
</div>
<nav id="pocket" aria-label="Alati pregleda"></nav>
</div>
<div id="return-spot"></div>
<div id="float" hidden></div>
<dialog id="popup" aria-labelledby="modalHeading"></dialog>
<div id="notice" role="status" aria-live="polite"></div>`;
const LOGO = "/aplikacija/favicon.svg";
/** From this many blocks on, the browser leaves the chapters off the screen undrawn (uzor/odstupanja.css). */
const LONG = 150;

/** `root` stands for the prototype's <html>, `body` for its <body>. */
export function createReader(root: HTMLElement, body: HTMLElement, initial: ReaderData, ports: Ports = {}, own?: (kit: ReaderKit) => Partial<Parts>) {
  let data = initial;
  let sentences = false;
  body.innerHTML = SKELETON;
  const h = esc;
  const $ = (s: string) => body.querySelector<HTMLElement>(s);
  const el = (id: string) => $("#" + id)!;
  const all = (s: string) => [...body.querySelectorAll<HTMLElement>(s)];
  const flow = el("flow"), article = el("material"), side = el("rail"), popup = el("popup") as HTMLDialogElement, float = el("float");
  side.setAttribute("aria-label", data.railLabel);

  let infoTimer: ReturnType<typeof setTimeout> | undefined, flashTimer: typeof infoTimer, timeoutBack: typeof infoTimer, st: typeof infoTimer;
  let drawerOpener: Element | null = null, returnFocus: Element | null = null;
  let query = "", highlight: Anchor | null = null, active = 0, mode: Mode = "read", panel = "contents", filter: "open" | "all" = "open";
  let diffOnly = true, prevMark: string | null = null, found: Anchor[] = [], captured: Anchor | null = null, frame = 0, settling = 0, place = data.place;
  const earlier = () => data.versions.filter((v) => v.revision < data.revision);
  let from = earlier().at(-1)?.revision ?? 0;
  const look: Look = { paper: "light", sans: false, size: 100, ...ports.look };

  const versionOf = (v: number) => data.versions.find((x) => x.revision === v);
  const content = (id: string, v = data.revision) => versionOf(v)?.text?.get(id) ?? "";
  const chapterOf = (id: string) => data.chapters.findIndex((c) => c.blocks.includes(id));
  /** The prototype keeps the number out of a chapter's name; our titles may carry their own. */
  const plain = (title: string) => title.replace(/^\d+(\.\d+)*\.?\s+/, "");
  const chapterName = (id?: string | null) => plain((id && data.chapters[chapterOf(id)]?.title) || "") || "Cijeli rad";
  const validAnchor = (a: Anchor | null | undefined): a is Anchor => !!a && a.start >= 0 && a.end > a.start && content(a.block).slice(a.start, a.end) === a.quote;
  const unresolved = () => data.comments.filter((x) => !x.resolved);
  const linked = (id: string) => unresolved().filter((c) => placesOf(c).some((a) => a.block === id && validAnchor(a)));
  /** Counted through the whole work, as the prototype does; it tells apart two marks of one chapter. */
  const blockNumber = (id: string) => data.chapters.flatMap((c) => c.blocks).indexOf(id) + 1;
  const paraOf = (id: string) => all("#material .fr-para").find((x) => x.querySelector<HTMLElement>("[data-p]")?.dataset.p === id);
  const paragraph = (id: string) => quoted(id, content(id), 0, content(id).length);
  const wordCount = (v = data.revision) => counted(words(versionOf(v)?.text), "riječ", "riječi", "riječi");
  const chapterCount = () => counted(data.chapters.length, "poglavlje", "poglavlja", "poglavlja");
  /** A text that was not read has no size to state. */
  const hasText = () => !!versionOf(data.revision)?.text?.size;
  const small = () => matchMedia("(max-width:980px)").matches;
  const short = (n: number) => String(n).padStart(2, "0");

  function standing() {
    const box = el("standing"), text = data.notice ?? "";
    if (box.textContent !== text) box.textContent = text;
  }
  function message(text: string, sticky = false) {
    const box = el("notice"); clearTimeout(infoTimer); box.textContent = text;
    if (!sticky) infoTimer = setTimeout(() => { box.textContent = ""; }, 2950);
  }
  function theme() {
    root.dataset.paper = look.paper;
    root.style.setProperty("--reading-size", String(look.size / 100));
    body.classList.toggle("sanserif", look.sans);
  }
  function mast() {
    const readings = [["read", "Cijeli rad", "BookOpen"], ["diff", "Usporedba", "Columns2"], ["receipt", "O predaji", "FileCheck2"]] as const;
    el("mast").innerHTML = `<div class="fr-brand">${btn("menu", `<img width="34" height="31" alt="" src="${LOGO}"><span>Ductura</span>`, "fr-logo", "Ductura, izbornik")}<i></i><span>Predani rad</span></div>
 <nav aria-label="Prikazi rada">${readings.filter(([m]) => m !== "diff" || from > 0).map(([m, t, i]) => B("view:" + m, t, i, "fr-nav", m === mode ? 'aria-current="page"' : "")).join("")}</nav>
 <div class="fr-actions">${IB("exports", "Download", "Preuzmi ili ispiši", 19)}
 ${P.mainAction()}
 ${IB("menu", "Menu", "Više mogućnosti", 21, "fr-phone")}</div>`;
    const items = [...P.tabs(), ["info", "Predaja", "FileCheck2"] as Tab];
    el("pocket").style.setProperty("--stupaca", String(items.length));
    el("pocket").innerHTML = items.map(([a, t, i]) => B("panel:" + a, t, i, "fr-navitem")).join("");
  }
  function bar() {
    const full = body.classList.contains("fr-full");
    el("bar").innerHTML = `<div class="fr-metabar">${mode === "read"
      ? sentences ? B("sentences", "Zatvori", "X", "soft") : I("LockKeyhole", 15) + "<strong>Verzija " + data.revision + "</strong>" + (hasText() ? "<span>" + wordCount() + '</span><span class="fr-ext">' + chapterCount() + "</span>" : "")
      : B("view:read", "Cijeli rad", "BookOpen", "quiet") + "<span> / </span>" + (mode === "diff" ? "Usporedba" : "O predaji")}</div><div class="fr-row">
 ${mode === "read" ? P.barTools() + (ports.onPlace && place !== undefined ? IB("bookmark", place ? "BookmarkCheck" : "Bookmark", place ? "Nastavi čitati ili promijeni oznaku" : "Označi mjesto za nastavak", 18, place ? "fr-gold" : "") : "") + IB("search", "Search", "Pronađi u radu") + btn("appearance", "Aa", "icon-btn fr-aa", "Postavke čitanja") : IB("appearance", "SunMoon", "Postavke čitanja")}
 ${IB("focus", full ? "Minimize" : "Maximize", full ? "Izađi iz fokusa" : "Čitanje bez ometanja", 17)}</div>`;
  }
  const initials = () => data.student.split(/\s+/).map((w) => w.charAt(0)).join("").slice(0, 2).toLocaleUpperCase("hr");
  const cover = () => `<header class="fr-cover"><div class="fr-imprint"><div class="fr-eyebrow"><em></em> ${h(data.workType)}</div>
<h1>${h(data.title)}</h1>
<div class="fr-who"><span class="fr-monogram" aria-hidden="true">${h(initials())}</span><span><b>${h(data.student)}</b>${data.institution ? `<small>${h(data.institution)}</small>` : ""}</span></div></div></header>`;
  const textsOf = (node: Node) => {
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), nodes: Text[] = [];
    while (walk.nextNode()) if (!walk.currentNode.parentElement?.closest("[data-atom]")) nodes.push(walk.currentNode as Text);
    return nodes;
  };
  const written = (node: Node) => textsOf(node).map((t) => t.data).join("");
  const holder = (id: string) => { const tag = ports.tag?.(id) ?? "p"; return `<${tag} data-p="${h(id)}"></${tag}>`; };
  /** Link only the text the verified replay counts. Formatting may split a sentence across runs. */
  function linkSentences(p: HTMLElement, id: string, text: string, path: string) {
    if (written(p) !== text || p.querySelector("a, button")) return;
    const ranges = sentenceRanges(text);
    let at = 0, index = 0;
    for (const node of textsOf(p)) {
      const end = at + node.length;
      let part = node;
      while (index < ranges.length && at < end) {
        const range = ranges[index]!;
        if (range.from >= end) break;
        if (at < range.from) { part = part.splitText(range.from - at); at = range.from; }
        const rest = range.to < end ? part.splitText(range.to - at) : null;
        const href = sentenceLink(path, id, range.from, range.to, data.revision);
        if (href) {
          // As in the reader menu, render only the local, pinned address. The sentence stays a text node.
          const template = document.createElement("template");
          template.innerHTML = `<a href="${esc(href)}"></a>`;
          const link = template.content.querySelector("a")!;
          link.title = "Nastanak rečenice";
          link.style.color = "inherit";
          link.style.textDecoration = "underline dotted";
          if (at === range.from) link.setAttribute("aria-label", "Nastanak rečenice: " + range.text);
          else link.tabIndex = -1;
          part.replaceWith(link); link.append(part);
        }
        at = Math.min(end, range.to);
        if (at === range.to) index++;
        if (rest) part = rest;
      }
      at = end;
    }
  }
  /** Puts the paragraph's text in place, drawn by our engine when it is given, and marks the found place in it. */
  function markText(p: HTMLElement) {
    const id = p.dataset.p!, tx = content(id);
    const focus = highlight?.block === id && validAnchor(highlight) ? highlight : null;
    p.replaceChildren();
    if (ports.fill) ports.fill(p, id); else p.textContent = tx;
    if (sentences && ports.replayPath) return linkSentences(p, id, tx, ports.replayPath);
    const own = P.marks(id).filter((m) => m.anchor.block === id && validAnchor(m.anchor));
    if ((!focus && !own.length) || written(p) !== tx) return;
    const points = [...new Set([focus, ...own.map((m) => m.anchor)].flatMap((z) => (z ? [z.start, z.end] : [])))].sort((x, y) => x - y);
    // The range may cross our engine's own elements, so each text node gets its own mark.
    const nodes = textsOf(p);
    let at = 0;
    for (const node of nodes) {
      const base = at; at += node.length;
      let part = node, begin = base;
      for (const end of [...points.filter((x) => x > base && x < at), at]) {
        const rest = end < at ? part.splitText(end - begin) : null;
        const covers = (z: Anchor) => z.start <= begin && end <= z.end;
        const mine = own.find((m) => covers(m.anchor));
        if ((focus && covers(focus)) || mine) {
          const mark = document.createElement("mark");
          if (focus && covers(focus)) mark.className = "fr-hit"; else { mark.className = mine!.className; mark.dataset.note = mine!.key; }
          part.replaceWith(mark); mark.append(part);
        }
        if (rest) { part = rest; begin = end; }
      }
    }
  }
  const label = (i: number) => h(data.chapters[i]!.title);
  function manuscript() {
    article.className = "fr-sheet" + (data.chapters.reduce((n, c) => n + c.blocks.length, 0) > LONG ? " fr-long" : "");
    article.innerHTML = P.beforeSheet() + cover() + `<div class="fr-blocks">${data.chapters.map((c, i) => `<section class="fr-chapter" id="part-${i}" data-ch="${i}">${c.title ? `<header><h2>${label(i)}</h2>${P.chapterTools(i)}</header>` : ""}
 ${c.blocks.map((id) => P.para(id)).join("")}${P.endChapter(i)}</section>`).join("")}
 <footer class="fr-colophon"><img src="${LOGO}" width="23" alt="">Kraj rada</footer></div>`;
    all("#material [data-p]").forEach(markText);
    // A chapter not drawn yet takes about the room its text will need.
    if (article.classList.contains("fr-long")) all("#material .fr-chapter").forEach((part, i) => {
      const lines = data.chapters[i]!.blocks.reduce((n, id) => n + Math.ceil(content(id).length / (small() ? 38 : 82)) + .5, 4);
      part.style.setProperty("contain-intrinsic-size", "auto " + Math.round(lines * 36 * look.size / 100) + "px");
    });
  }
  /** The whole work for the paper, beside the frame the print styles hide. Also when the browser's own command prints. */
  function preparePrint() { if (!$("#fr-print")) body.append(whole()); }
  function whole() {
    const out = document.createElement("div"); out.id = "fr-print"; out.classList.add("fr-sheet");
    out.innerHTML = cover() + data.chapters.map((c, i) => `<section>${c.title ? `<h2>${label(i)}</h2>` : ""}${c.blocks.map(holder).join("")}</section>`).join("");
    for (const p of out.querySelectorAll<HTMLElement>("[data-p]")) if (ports.fill) ports.fill(p, p.dataset.p!); else p.textContent = content(p.dataset.p!);
    return out;
  }
  function print() { popup.close(); preparePrint(); window.print(); }
  function toTop() { cancelAnimationFrame(settling); flow.scrollTop = 0; }
  function jump(node: Element | null | undefined, offset = 27) {
    if (!node) return;
    const away = () => node.getBoundingClientRect().top - flow.getBoundingClientRect().top - offset;
    flow.scrollTop = Math.max(0, flow.scrollTop + away());
    cancelAnimationFrame(settling);
    if (!article.classList.contains("fr-long")) return;
    // What the browser had not drawn yet gets its real height only now, so the place is taken again until it stays.
    let left = 20, stays = 0;
    const settle = () => {
      if (!node.isConnected) return;
      const before = flow.scrollTop;
      if (Math.abs(away()) > 1) flow.scrollTop = Math.max(0, before + away());
      stays = flow.scrollTop === before ? stays + 1 : 0;
      if (--left && stays < 3) settling = requestAnimationFrame(settle);
    };
    settling = requestAnimationFrame(settle);
  }
  function locateAnchor(a: Anchor | null | undefined) {
    if (!validAnchor(a)) return message("Odabrani dio nije dostupan u ovoj verziji.");
    const here = mode === "read" ? closestPassage() : undefined;
    prevMark = here && a.block !== here ? here : null;
    hideAside(); if (popup.open) popup.close();
    if (mode !== "read") view("read", false);
    highlight = a; manuscript(); active = Math.max(0, chapterOf(a.block)); positionSide();
    const place = paraOf(a.block); if (prevMark) offerBack(prevMark);
    jump(place?.querySelector(".fr-hit") ?? place, Math.min(142, flow.clientHeight * .26));
    clearTimeout(flashTimer); flashTimer = setTimeout(() => {
      if (highlight !== a) return;
      highlight = null; place?.classList.remove("targeted");
      const p = place?.querySelector<HTMLElement>("[data-p]"); if (p && !getSelection()?.toString()) markText(p);
    }, 6700);
  }
  const offerBack = (id: string) => offer("backTo:" + id, "Natrag: " + h(chapterName(id)), "Undo2");
  /** A short-lived offer over the text; `label` is markup. */
  function offer(command: string, label: string, icon: Glyph) {
    const back = el("return-spot"); clearTimeout(timeoutBack);
    back.innerHTML = B(command, label, icon, "secondary");
    timeoutBack = setTimeout(() => back.replaceChildren(), 7700);
  }
  function closestPassage() {
    const box = flow.getBoundingClientRect(), edge = box.top + Math.min(90, box.height * .15), below = (n: HTMLElement) => n.getBoundingClientRect().bottom >= edge;
    // Chapter by chapter, so that a long work does not measure what is far above the screen.
    for (const part of all("#material [data-ch]").filter(below)) {
      const step = [...part.querySelectorAll<HTMLElement>("[data-p]")].find(below);
      if (step) return step.dataset.p;
    }
    return all("#material [data-p]").at(-1)?.dataset.p;
  }
  function bookmark() {
    const saved = place && content(place) ? place : null, here = closestPassage();
    const excerpt = (id: string) => `<span class="fr-tag">${h(chapterName(id))}</span><blockquote class="fr-quote">${h(content(id))}</blockquote>`;
    if (!here) return;
    dlg("Mjesto za nastavak", `<div class="fr-stack">${saved ? excerpt(saved) + B("resume", "Nastavi čitati", "BookOpen", "primary") : ""}${here !== saved
      ? "<b>Trenutačni odlomak</b>" + excerpt(here) + B("mark:" + here, saved ? "Premjesti oznaku ovamo" : "Označi ovo mjesto", "BookmarkPlus", saved ? "secondary" : "primary") : ""}
 <small class="fr-fine">Oznaka je vidljiva samo tebi.</small></div>`, (place ? B("unmark", "Ukloni oznaku", "BookmarkMinus", "quiet") : "") + B("dismiss", "Zatvori", "", "soft"));
  }
  async function keepPlace(next: string | null) {
    popup.close();
    const kept = await ports.onPlace?.(next).catch(() => false);
    if (off.signal.aborted) return;
    if (kept) { place = next; bar(); }
    message(!kept ? "Oznaka nije spremljena. Pokušaj ponovno." : next ? "Mjesto za nastavak označeno." : "Oznaka je uklonjena.");
  }
  function goChapter(i: number) {
    hideAside(); if (popup.open) popup.close(); el("return-spot").replaceChildren();
    if (mode === "receipt" || (mode === "diff" && !$("#part-" + i))) view("read", false);
    highlight = null; active = i; positionSide(); if (i === 0) toTop(); else jump($("#part-" + i), 9);
  }
  function positionSide() {
    all(".fr-tocrow").forEach((row, i) => {
      row.classList.toggle("is-current", i === active); const b = row.querySelector("button");
      if (i === active) b?.setAttribute("aria-current", "location"); else b?.removeAttribute("aria-current");
    });
  }
  function syncChapter() {
    if (mode === "receipt") return;
    let n = 0; const edge = flow.getBoundingClientRect().top, sections = all("[data-ch]");
    sections.forEach((x) => { if (x.getBoundingClientRect().top <= edge + Math.min(160, flow.clientHeight * .33)) n = Number(x.dataset.ch); });
    if (flow.scrollTop > 0 && flow.scrollTop + flow.clientHeight >= flow.scrollHeight - 4) n = Number(sections.at(-1)?.dataset.ch ?? 0);
    if (n !== active) { active = n; positionSide(); }
  }
  const submittedAt = () => versionOf(data.revision)?.at ?? "";
  const timeline = () => `<div class="fr-timeline">${[...earlier().slice(-2), ...data.versions.filter((v) => v.revision === data.revision)].map(({ revision: n, at }) => {
    const last = n === data.revision, day = shortDate(at);
    return btn(last ? "view:receipt" : "compare:" + n, `<b>V${n}</b> <i></i><small>${h(day)}</small>`, last ? "final" : "", `V${n} ${day}, ` + (last ? "otvori potvrdu predaje" : "usporedi s predanom verzijom"));
  }).join("")}</div>`;
  function receiptCard() {
    return `<section class="fr-proof">
 <div class="fr-between"><h2>Predaja</h2><span class="fr-status">${I("CircleCheck", 15)} Predano</span></div>
 <div class="fr-dateline">${I("CalendarDays", 16)} ${h(timeOf(submittedAt()))}</div>
 ${timeline()}
 </section>`;
  }
  function toc() {
    return `<div class="fr-toc">${data.chapters.map((c, i) => `<div class="fr-tocrow${i === active ? " is-current" : ""}">
 ${btn("jump:" + i, `<span class="fr-num">${c.title.trim().toLocaleLowerCase("hr") === "literatura" ? I("BookMarked", 15) : short(i + 1)}</span><span>${h(plain(c.title) || "Početak rada")}</span>`, "fr-chlink", "", i === active ? 'aria-current="location"' : "")}${P.tocTools(i)}</div>`).join("")}</div>${P.tocFoot()}`;
  }
  function commentBox(c: ReaderComment) {
    const a = placesOf(c).find(validAnchor);
    return `<section class="fr-record"><div class="fr-between"><span class="fr-tag">${I(c.resolved ? "CheckCheck" : "MessagesSquare", 15)} ${h(chapterName(c.anchor?.block))}, ${c.resolved ? "riješeno" : "otvoreno"}</span></div>
 ${a ? btn("remark:" + c.id, h(a.quote), "fr-quote") : ""}${c.by ? `<small>${h(c.by)}</small>` : ""}<p>${h(c.body)}</p>
 ${c.replies.map((r) => `<p class="fr-reply"><strong>${h(r.who)}</strong> ${h(r.text)}</p>`).join("")}${P.commentNote(c)}
 ${a || P.commentTools(c) ? `<div class="fr-row">${a ? B("remark:" + c.id, "U radu", "ScanText", "quiet") : ""}${P.commentTools(c)}</div>` : ""}</section>`;
  }
  function remarks() {
    const rows = data.comments.filter((c) => filter === "all" || !c.resolved);
    const choice = (k: typeof filter, text: string) => B("filter:" + k, text, "", "quiet " + (filter === k ? "gold" : ""), 'aria-pressed="' + (filter === k) + '"');
    return `<div class="fr-stack"><div class="fr-between">${choice("open", "Otvoreni: " + unresolved().length)}${choice("all", "Svi: " + data.comments.length)}</div>${rows.map((c) => P.commentBox(c)).join("")
      || `<p class="fr-fine">${filter === "open" ? "Nema otvorenih komentara za ovu verziju." : "Nema komentara za ovu verziju."}</p>`}</div>`;
  }
  function panelBody() {
    if (panel === "contents") return toc();
    if (panel === "remarks") return remarks();
    return P.receiptCard() + B("view:receipt", "Podaci i potvrda predaje", "FileCheck2", "secondary fr-w100");
  }
  const pills = () => `<nav class="fr-side-tabs" aria-label="Pregled rada">${P.tabs().map(([a, l, , n]) => B("panel:" + a, l + (n ? `<span>${n}</span>` : ""), "", "", 'aria-pressed="' + (a === panel) + '"')).join("")}</nav>`;
  function renderSide() {
    side.innerHTML = `<div class="fr-phone fr-dhead"><b>${panel === "info" ? "O predaji" : h(data.railTitle)}</b>${IB("hideAside", "X", "Zatvori pregled")}</div>
 <div class="fr-wide">${P.receiptCard()}</div>
 ${P.pills()}
 <div class="fr-sidebody">${P.panelBody()}</div>
 <div class="fr-last">${P.foot()}${IB("menu", "Ellipsis", "Ostali alati")}</div>`;
  }
  const behind = () => ["return-spot", "mast", "reading", "pocket"].map(el);
  function hideAside() {
    if (!side.classList.contains("shown")) return;
    side.classList.remove("shown"); el("veil").hidden = true;
    behind().forEach((x) => x.removeAttribute("inert"));
    if (drawerOpener?.isConnected) (drawerOpener as HTMLElement).focus({ preventScroll: true });
  }
  function showPanel(k: string) {
    panel = k; renderSide();
    if (small()) {
      if (!side.classList.contains("shown")) drawerOpener = document.activeElement;
      side.classList.add("shown"); el("veil").hidden = false;
      behind().forEach((x) => x.setAttribute("inert", ""));
      side.querySelector<HTMLElement>("[data-act=hideAside]")?.focus({ preventScroll: true });
    } else body.classList.remove("fr-full");
  }

  function difference() {
    const before = versionOf(from), old = before?.text, now = versionOf(data.revision)?.text;
    if (!old && !before?.failed) ports.onVersion?.(from);
    const ids = old && now ? changed(old, now) : [];
    const rowsOf = (list: readonly string[]) => list.filter((id) => !diffOnly || ids.includes(id)).map((id) => {
      const was = content(id, from), is = content(id);
      if (!was && !is) return "";
      const pick = is && chapterOf(id) >= 0 ? B("passage:" + id, "Otvori u radu", "ScanText", "fr-endmark") : "";
      return `<div class="fr-differ"><p>${diffMarkup(was, is)}</p>${pick}</div>`;
    }).join("");
    const group = data.chapters.map((c, i) => {
      const rows = rowsOf(c.blocks);
      return rows ? `<section class="fr-chapter" id="part-${i}" data-ch="${i}">${c.title ? `<h2>${label(i)}</h2>` : ""}${rows}</section>` : "";
    }).join("");
    // Our versions also hold the headings, and may lose a paragraph altogether; neither is in a chapter's list, so they come last.
    const outside = ids.filter((id) => chapterOf(id) < 0);
    const extra = (name: string, list: readonly string[]) => { const rows = rowsOf(list); return rows ? `<section class="fr-chapter"><h2>${name}</h2>${rows}</section>` : ""; };
    const others = extra("Promijenjeni naslovi", outside.filter((id) => content(id))) + extra("Uklonjeni odlomci", outside.filter((id) => !content(id)));
    const body = old && now
      ? `<div class="fr-between fr-wrap"><span>Izmijenjeni odlomci: ${ids.length}</span>${B("filterdiff", "Samo razlike", diffOnly ? "CircleCheck" : "Circle", "fr-endmark", 'aria-pressed="' + diffOnly + '"')}</div>
 ${group + others || '<p class="fr-caption">U ovim verzijama nema razlike u tekstu.</p>'}`
      : `<p class="fr-caption" role="status">${before?.failed ? `Tekst verzije ${from} nije se učitao.` : `Učitavam verziju ${from}.`}</p>`;
    article.className = "fr-sheet fr-alt";
    article.innerHTML = `<div class="fr-eyebrow"><em></em> Poslane verzije</div><h1>Usporedba rada</h1>
 <div class="fr-row fr-wrap">${earlier().map(({ revision: t }) => B("compare:" + t, "V" + t + " i V" + data.revision, "", "fr-option", 'aria-pressed="' + (t === from) + '"')).join("")}</div>
 <div class="fr-legend"><span><del>Uklonjeno</del> iz V${from}</span><span><ins>Dodano</ins> u V${data.revision}</span></div>
 ${body}`;
  }
  function receipt() {
    const exports = (ports.onReceipt ? B("proof", "Preuzmi potvrdu", "FileDown", "fr-option") : "") + (ports.onText ? B("text", "Preuzmi rad", "Download", "fr-option") : "");
    // The word counts of the earlier versions come with their text.
    for (const v of earlier()) if (!v.text && !v.failed) ports.onVersion?.(v.revision);
    article.className = "fr-sheet fr-alt";
    article.innerHTML = `<h1>Potvrda predaje</h1>
 <h2 class="fr-receipt-title">${h(data.title)}</h2>
 <div class="fr-details">${H("Autor", h(data.student))}${data.institution ? H("Ustanova", h(data.institution)) : ""}${H("Vrsta rada", h(data.workType))}${data.teacher ? H("Nastavnik", h(data.teacher)) : ""}${H("Datum predaje", h(timeOf(submittedAt())))}${data.receiptId ? H("Oznaka predaje", h(data.receiptId)) : ""}${hasText() ? H("Dokument", wordCount() + ", " + chapterCount()) : ""}${H("Stanje", I("LockKeyhole", 16) + " Zaključana verzija " + data.revision)}</div>
 ${exports ? `<div class="fr-row fr-wrap">${exports}</div>` : ""}
 <section class="fr-records"><h2>Poslane verzije</h2>${data.versions.filter((v) => v.revision <= data.revision).map((v) => `<div class="fr-pair"><span>V${v.revision}, ${h(shortDate(v.at))}</span><b>${v.text ? wordCount(v.revision) : ""}</b>${v.revision === data.revision ? B("view:read", "Čitaj", "BookOpen", "fr-endmark") : B("compare:" + v.revision, "Usporedi", "Columns2", "fr-endmark")}</div>`).join("")}</section>`;
    if (!ports.onReceiptShown) return;
    const place = document.createElement("div"); article.append(place);
    placed = true; ports.onReceiptShown(place);
  }
  let placed = false;
  function draw() {
    if (placed && mode !== "receipt") { placed = false; ports.onReceiptShown?.(null); }
    if (mode === "read") manuscript(); else if (mode === "diff") difference(); else receipt();
  }
  function view(m: Mode, toStart = true) {
    if (m !== "read") sentences = false;
    if (popup.open) popup.close(); hideAside(); float.hidden = true; mode = m; el("return-spot").replaceChildren();
    mast(); bar(); draw();
    if (toStart) toTop(); syncChapter(); if (panel === "info") panel = "contents"; renderSide();
  }
  /** `title`, `html` and `foot` are markup. */
  function dlg(title: string, html: string, foot = "", kind = "") {
    if (!popup.open) returnFocus = document.activeElement;
    float.hidden = true;
    popup.className = "fr-dialog " + kind;
    popup.innerHTML = `<div class="fr-dtop"><h2 id="modalHeading">${title}</h2>${IB("dismiss", "X", "Zatvori")}</div><div class="fr-dbody">${html}</div>${foot ? `<div class="fr-dfoot">${foot}</div>` : ""}`;
    if (!popup.open) popup.showModal();
    popup.querySelector(".fr-dbody")!.scrollTop = 0;
    (popup.querySelector<HTMLElement>("[data-first]") ?? popup.querySelector("button"))?.focus({ preventScroll: true });
  }
  function atBlock(id: string) {
    const threads = linked(id); if (!threads.length) return;
    dlg(h(chapterName(id)) + ", komentari", `<div class="fr-stack">${threads.map((c) => P.commentBox(c)).join("")}</div>`, B("passage:" + id, "U radu", "ScanText", "soft") + B("dismiss", "Zatvori", "", "soft"));
  }
  function menu() {
    dlg("Predani rad", `<div class="fr-stack fr-list">
 ${option("view:read", "BookOpen", "Cijeli rad", "Zaključana verzija " + data.revision)}
 ${from > 0 ? option("view:diff", "Columns2", "Usporedba", "Razlike između poslanih verzija") : ""}
 ${option("view:receipt", "FileCheck2", "O predaji", "Podaci, potvrda i prethodne verzije")}
 ${ports.replayPath && hasText() && mode === "read" ? option("sentences", "CirclePlay", sentences ? "Zatvori nastanak rečenice" : "Nastanak rečenice", "Odaberi rečenicu u predanoj verziji rada") : ""}
 ${P.menuFirst()}
 ${option("exports", "Download", "Preuzmi ili ispiši", "Tekst rada i potvrda predaje")}
 ${option("appearance", "SunMoon", "Postavke čitanja", "Sučelje, list i veličina slova")}
 ${P.menuOptions()}</div>`);
  }
  function downloads() {
    dlg("Preuzmi ili ispiši", `<div class="fr-stack fr-list">
 ${ports.onText ? option("text", "BookOpen", "Predani rad", "Tekst verzije " + data.revision) : ""}
 ${ports.onReceipt ? option("proof", "FileCheck2", "Potvrda predaje", "Datum, oznaka i podaci o radu") : ""}
 ${P.downloadOptions()}
 ${option("print", "Printer", "Ispiši rad ili spremi kao PDF", "Otvara ispis predane verzije")}</div>`);
  }
  function appearance() {
    const pair = (k: string, now: string, options: readonly (readonly [string, string, Glyph])[]) => `<div class="fr-settings">${options.map(([v, name, icon]) => B("set:" + k + ":" + v, name, icon, "fr-type", 'aria-pressed="' + (now === v) + '"')).join("")}</div>`;
    dlg("Postavke čitanja", `<div class="fr-stack">
 ${ports.theme ? `<div>Sučelje</div>${pair("theme", ports.theme.get(), [["dark", "Grafitno", "Moon"], ["light", "Svijetlo", "Sun"]])}` : ""}
 <div>List</div>${pair("paper", look.paper, [["light", "Svijetli", "FileText"], ["dark", "Tamni", "Moon"]])}
 <div>Pismo</div>${pair("sans", String(look.sans), [["false", "Newsreader", "BookOpen"], ["true", "Instrument", "Type"]])}
 <div class="fr-between"><span>Veličina teksta</span><div class="fr-row">${IB("size:-10", "Minus", "Smanji tekst")}<b>${look.size} %</b>${IB("size:10", "Plus", "Povećaj tekst")}</div></div></div>`,
    B("normal", "Zadani prikaz", "", "soft") + B("dismiss", "Gotovo", "Check", "primary"));
  }
  function search() {
    hideAside();
    dlg("Pronađi u radu", `<div class="fr-stack"><input type="search" data-first aria-label="Pronađi u radu" id="query" placeholder="Riječ ili dio rečenice" value="${h(query)}"><div id="fr-results"></div></div>`);
    results();
  }
  function results() {
    found = []; const q = query.trim().toLocaleLowerCase("hr");
    if (q) for (const id of data.chapters.flatMap((c) => c.blocks)) {
      const t = content(id).toLocaleLowerCase("hr"); let i = t.indexOf(q);
      while (i >= 0 && found.length < 150) { const a = quoted(id, content(id), i, i + q.length); if (a) found.push(a); i = t.indexOf(q, i + q.length); }
    }
    $("#fr-results")!.innerHTML = !q ? '<p class="fr-fine">Pretraži cijelu predanu verziju, uključujući literaturu.</p>' : `<div class="fr-fine" role="status">${found.length ? "Rezultati: " + found.length : "Nema rezultata za ovaj upit."}</div><div class="fr-picker">${found.map((a, i) => {
      const t = content(a.block);
      return btn("result:" + i, "<strong>" + h(chapterName(a.block)) + "</strong><span>…" + h(t.slice(Math.max(0, a.start - 45), a.start)) + "<mark>" + h(a.quote) + "</mark>" + h(t.slice(a.end, a.end + 55)) + "…</span>", "fr-pick");
    }).join("")}</div>`;
  }
  function selection() {
    const tools = P.selectionTools();
    if (!tools || popup.open || mode !== "read") return;
    const s = getSelection(); if (!s?.rangeCount || s.isCollapsed) return;
    const range = s.getRangeAt(0), start = range.startContainer;
    const node = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>("[data-p]");
    if (!node || !article.contains(node) || !node.contains(range.endContainer)) return;
    const prefix = range.cloneRange(); prefix.selectNodeContents(node); prefix.setEnd(start, range.startOffset);
    const t = written(range.cloneContents()), off = written(prefix.cloneContents()).length, id = node.dataset.p!;
    captured = quoted(id, content(id), off, off + t.length);
    if (!captured || t !== captured.quote) return;
    const rect = range.getBoundingClientRect();
    float.innerHTML = tools;
    float.hidden = false;
    const above = rect.top - float.offsetHeight - 9;
    float.style.top = (above < 58 ? Math.min(rect.bottom + 8, innerHeight - float.offsetHeight - 12) : above) + "px";
    float.style.left = Math.max(6, Math.min(innerWidth - float.offsetWidth - 6, (rect.left + rect.right - float.offsetWidth) / 2)) + "px";
  }
  /** The prototype redraws a part with innerHTML; the control that did it must keep the keyboard focus. */
  function focusOn(command: string) {
    const scope = popup.open ? popup : body;
    [...scope.querySelectorAll<HTMLElement>("[data-act]")].find((x) => x.dataset.act === command)?.focus({ preventScroll: true });
  }
  function perform(command: string) {
    const [a = "", k = "", val = ""] = command.split(":"), i = Number(k);
    if (a !== "sel") float.hidden = true;
    switch (a) {
      case "sentences":
        if (popup.open) popup.close();
        sentences = !sentences;
        bar(); manuscript();
        if (sentences) { message("Odaberi podcrtanu rečenicu."); flow.focus({ preventScroll: true }); }
        else focusOn("menu");
        break;
      case "view": view(k as Mode); break;
      case "menu": menu(); break;
      case "backTo": jump(paraOf(k)); el("return-spot").replaceChildren(); prevMark = null; break;
      case "bookmark": bookmark(); break;
      case "resume": if (place) locateAnchor(paragraph(place)); break;
      case "mark": void keepPlace(k); break;
      case "unmark": void keepPlace(null); break;
      case "exports": downloads(); break;
      case "appearance": appearance(); break;
      case "set": case "size": case "normal":
        if (a === "size") look.size = Math.max(80, Math.min(150, look.size + i));
        if (a === "set" && k === "theme") ports.theme?.set(val as Theme);
        if (a === "set" && k === "paper") look.paper = val as Look["paper"];
        if (a === "set" && k === "sans") look.sans = val === "true";
        if (a === "normal") { Object.assign(look, { paper: "light", sans: false, size: 100 }); ports.theme?.set("dark"); }
        theme(); ports.onLook?.({ ...look }); appearance(); focusOn(command); break;
      case "focus": {
        const here = closestPassage(), place = here ? paraOf(here) : undefined, atTop = flow.scrollTop < 3;
        const y = place ? place.getBoundingClientRect().top - flow.getBoundingClientRect().top : 0;
        body.classList.toggle("fr-full"); bar(); focusOn("focus");
        if (place && !atTop) jump(place, y);
        break;
      }
      case "compare": from = i; view("diff"); break;
      case "filterdiff": diffOnly = !diffOnly; difference(); flow.scrollTop = 0; break;
      case "jump": goChapter(i); break;
      case "panel": showPanel(k); break;
      case "hideAside": hideAside(); break;
      case "search": search(); break;
      case "result": locateAnchor(found[i]); break;
      case "passage": locateAnchor(paragraph(k)); break;
      case "filter": filter = k === "all" ? "all" : "open"; renderSide(); break;
      case "remark": { const c = data.comments.find((x) => x.id === k); if (c) locateAnchor(placesOf(c).find(validAnchor)); break; }
      case "at": P.atBlock(k); break;
      case "dismiss": popup.close(); break;
      case "proof": popup.close(); ports.onReceipt?.(); break;
      case "text": popup.close(); ports.onText?.(); break;
      case "print": print(); break;
      default: P.perform(a, k, val);
    }
  }

  /** The text, the bar and the panel again, at the same place: for a change in what a role keeps. */
  function redraw() {
    const kept = flow.scrollTop;
    mast(); bar(); if (mode === "read") manuscript(); renderSide();
    flow.scrollTop = kept; syncChapter();
  }
  const kit: ReaderKit = {
    esc: h, I, B, IB, H, btn, option, dlg, message, view, showPanel, hideAside, renderSide, mast, locateAnchor, atBlock, paragraph, timeline, toc, remarks, panelBody, pills,
    popup, chapterName, linked, validAnchor, content, wordCount,
    commentBox: (c) => P.commentBox(c), holder, whole, redraw, activeChapter: () => active, clearHighlight: () => { highlight = null; }, offer, atStart: () => flow.scrollTop === 0,
    data: () => data, panel: () => panel, mode: () => mode, captured: () => captured,
    openPanel: (k) => { panel = k; },
  };
  const P: Parts = {
    tabs: () => [["contents", "Sadržaj", "ListTree"], ["remarks", "Komentari", "MessagesSquare", unresolved().length]],
    mainAction: () => "",
    para: (id) => {
      const n = linked(id).length;
      return `<div class="fr-para${highlight?.block === id ? " targeted" : ""}">${holder(id)}${n ? `<div class="fr-margin">${btn("at:" + id, I("MessageSquareText", 16) + (n > 1 ? "<span>" + n + "</span>" : ""), "fr-pin is-voice", "Komentari, " + chapterName(id) + ", odlomak " + blockNumber(id))}</div>` : ""}</div>`;
    },
    beforeSheet: () => "", endChapter: () => "", chapterTools: () => "", marks: () => [], barTools: () => "", tocTools: () => "", tocFoot: () => "", commentTools: () => "", commentNote: () => "", key: () => false, input: () => {}, receiptCard, commentBox, panelBody, pills, foot: () => "", selectionTools: () => "", atBlock,
    menuFirst: () => "", menuOptions: () => "", downloadOptions: () => "", perform: () => {},
    ...own?.(kit),
  };

  const off = new AbortController(), on = { signal: off.signal };
  popup.addEventListener("close", () => { if (!popup.open && returnFocus?.isConnected) (returnFocus as HTMLElement).focus({ preventScroll: true }); }, on);
  body.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLElement>("[data-act]");
    if (!button) { const note = (e.target as Element).closest<HTMLElement>("[data-note]"); if (note && getSelection()?.isCollapsed !== false) perform("edit:" + note.dataset.note); return; }
    const command = button.dataset.act!;
    perform(command);
    if (!button.isConnected && (document.activeElement === document.body || document.activeElement === null)) focusOn(command);
  }, on);
  body.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.id === "query") { query = input.value; results(); } else P.input(input);
  }, on);
  document.addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement;
    // The page around the frame has its own keys and dialogs.
    if (e.defaultPrevented || (target !== document.body && !body.contains(target))) return;
    if (popup.open) {
      if (e.key === "Enter" && target.id === "query" && found.length) { e.preventDefault(); locateAnchor(found[0]); }
      if (e.key === "Enter" && target.id === "entry" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); perform("keep"); }
      return;
    }
    if (e.key === "Escape") {
      if (!float.hidden) { float.hidden = true; getSelection()?.removeAllRanges(); return; }
      if (side.classList.contains("shown")) hideAside(); else if (sentences) perform("sentences"); else if (body.classList.contains("fr-full")) perform("focus");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); search(); return; }
    if (e.ctrlKey || e.altKey || e.metaKey || target.closest("input,textarea,select,[contenteditable]")) return;
    if (side.classList.contains("shown")) return;
    if (e.key.toLowerCase() === "f") { e.preventDefault(); perform("focus"); }
    if (P.key(e.key.toLowerCase(), e.shiftKey)) e.preventDefault();
    if (["ArrowRight", "ArrowLeft"].includes(e.key) && mode === "read" && getSelection()?.isCollapsed !== false) {
      e.preventDefault(); goChapter(Math.min(data.chapters.length - 1, Math.max(0, active + (e.key === "ArrowRight" ? 1 : -1))));
    }
  }, on);
  document.addEventListener("selectionchange", () => { clearTimeout(st); if (getSelection()?.isCollapsed) float.hidden = true; else st = setTimeout(selection, 180); }, on);
  float.addEventListener("pointerdown", (e) => e.preventDefault(), on);
  flow.addEventListener("scroll", () => { float.hidden = true; if (!frame) frame = requestAnimationFrame(() => { frame = 0; syncChapter(); }); }, { passive: true, ...on });
  // The reader's own scrolling comes first.
  for (const name of ["wheel", "touchstart", "pointerdown"]) flow.addEventListener(name, () => cancelAnimationFrame(settling), { ...on, passive: true });
  window.addEventListener("beforeprint", preparePrint, on);
  window.addEventListener("afterprint", () => $("#fr-print")?.remove(), on);
  window.addEventListener("resize", () => { if (!small()) { hideAside(); if (panel === "info") { panel = "contents"; renderSide(); } } float.hidden = true; syncChapter(); }, on);

  theme(); standing(); view("read");
  const back = ports.replayPath && sentenceReturn(window.location.search);
  if (back && back.revision === data.revision) {
    const text = content(back.id);
    if (sentenceRanges(text).some(r => r.from === back.from && r.to === back.to)) {
      locateAnchor(quoted(back.id, text, back.from, back.to));
    }
  }

  return {
    kit,
    /** Opens a panel from outside; under 981 px as the drawer. */
    show: showPanel,
    hide: hideAside,
    /** New data in the same reading: the place, the open panel and an open dialog stay. */
    update(next: ReaderData) {
      if (next === data) return;
      const kept = flow.scrollTop;
      // A place marked here stays until the page brings another one.
      if (next.place !== data.place) place = next.place;
      data = next;
      if (!versionOf(from) || from >= data.revision) from = earlier().at(-1)?.revision ?? 0;
      standing(); mast(); bar(); draw(); renderSide();
      flow.scrollTop = kept; syncChapter();
    },
    destroy() {
      off.abort();
      if (placed) ports.onReceiptShown?.(null);
      for (const timer of [infoTimer, flashTimer, timeoutBack, st]) clearTimeout(timer);
      cancelAnimationFrame(frame); cancelAnimationFrame(settling);
      if (popup.open) popup.close();
      body.replaceChildren(); body.className = "";
      delete root.dataset.paper; root.style.removeProperty("--reading-size");
    },
  };
}

// The prototype's helpers that build markup. `label` and `html` are markup, `name`d texts are escaped here.
const I = (k: Glyph, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[k]}</svg>`;
const btn = (a: string, html: string, cl = "", name = "", extra = "") => `<button type="button" class="${cl}" data-act="${esc(a)}" ${name ? `aria-label="${esc(name)}" title="${esc(name)}" ` : ""}${extra}>${html}</button>`;
const B = (id: string, label: string, icon: Glyph | "" = "", cls = "soft", attrs = "") => btn(id, (icon ? I(icon) : "") + label, cls, "", attrs);
const IB = (a: string, i: Glyph, name: string, s = 18, c = "") => btn(a, I(i, s), "icon-btn " + c, name);
const H = (label: string, v: string) => `<div class="fr-pair"><span>${label}</span><strong>${v}</strong></div>`;
const option = (id: string, icon: Glyph, label: string, sub: string) => btn(id, I(icon, 21) + "<span><b>" + label + "</b><small>" + sub + "</small></span>", "fr-navrow");

/** What a role's parts are built from: the prototype's own functions. */
export type ReaderKit = {
  readonly esc: typeof esc; readonly I: typeof I; readonly B: typeof B; readonly IB: typeof IB; readonly H: typeof H; readonly btn: typeof btn; readonly option: typeof option;
  readonly dlg: (title: string, html: string, foot?: string, kind?: string) => void;
  readonly message: (text: string, sticky?: boolean) => void;
  readonly view: (mode: Mode, toStart?: boolean) => void;
  readonly showPanel: (id: string) => void;
  readonly hideAside: () => void;
  readonly renderSide: () => void;
  readonly mast: () => void;
  readonly locateAnchor: (a: Anchor | null | undefined) => void;
  readonly atBlock: (id: string) => void;
  readonly paragraph: (id: string) => Anchor | null;
  readonly timeline: () => string;
  readonly toc: () => string;
  readonly remarks: () => string;
  readonly panelBody: () => string;
  readonly pills: () => string;
  readonly popup: HTMLDialogElement;
  readonly chapterName: (id?: string | null) => string;
  readonly linked: (id: string) => readonly ReaderComment[];
  readonly validAnchor: (a: Anchor | null | undefined) => a is Anchor;
  readonly content: (id: string, revision?: number) => string;
  readonly wordCount: (revision?: number) => string;
  readonly commentBox: (c: ReaderComment) => string;
  /** The element a block's text is drawn into. */
  readonly holder: (id: string) => string;
  /** The whole work as it goes on paper, apart from the page. */
  readonly whole: () => HTMLElement;
  readonly redraw: () => void;
  readonly activeChapter: () => number;
  readonly clearHighlight: () => void;
  /** Nothing has been scrolled yet. */
  readonly atStart: () => boolean;
  /** A short-lived offer over the text; `label` is markup. */
  readonly offer: (command: string, label: string, icon: Glyph) => void;
  readonly data: () => ReaderData;
  readonly panel: () => string;
  readonly mode: () => Mode;
  readonly captured: () => Anchor | null;
  /** Chooses the panel without drawing it or opening the drawer, e.g. the first one of a role. */
  readonly openPanel: (id: string) => void;
};
