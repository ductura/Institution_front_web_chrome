// The teacher's half of predaja/reader.js: the prototype's own functions, by the same names and in the same order.
// Only the joints differ: what the prototype saved in the browser goes through review-data.ts, and a control that would
// have nowhere to save (the place to go on from, a question for the defence) is left out until it has a route.
import { createTextAnchor, resolveCommentAnchor, type TextAnchor } from "@/domain/collaboration";
import type { Parts, ReaderKit } from "../reader";
import { esc as h, type Anchor } from "../reader-model";
import type { CommentBankPort } from "../../teacher/comment-bank/model";
import { reviewPage, savePage } from "./files";
import { nextRemark } from "./next-remark";
import { phrases } from "./phrases";
import { changesSince } from "./since";
import { concludeReview, type Answer, type Fault, type Letter, type Note, type NoteType, type ReviewData } from "./review-data";

const TYPES: Readonly<Record<NoteType, string>> = { personal: "Privatna bilješka", feedback: "Osvrt uz tekst" };
const LETTER_LIMIT = 8000;
const NOTE_LIMIT = 3200;
const SAVE_AFTER = 800;
const FAULTS: Readonly<Record<Fault, string>> = {
  signedOut: "Prijava je istekla. Prijavi se ponovno pa nastavi.",
  conflict: "Pregled je promijenjen u drugoj kartici. Osvježi stranicu prije nastavka.",
  invalid: "Tekst nije prihvaćen. Provjeri duljinu i posebne znakove.",
  unavailable: "Nije spremljeno. Provjeri vezu i pokušaj ponovno.",
};
const lines = (text: string) => h(text).replace(/\n/g, "<br>");

type Placed = { readonly note: Note; readonly anchor: Anchor | null };

export type TeacherReview = {
  readonly parts: (kit: ReaderKit) => Partial<Parts>;
  /** Saves a letter still waiting for its pause and stops drawing. */
  readonly close: () => Promise<void>;
};

export type Around = {
  readonly menuOptions?: (kit: ReaderKit) => string;
  /** The next work of the assignment, offered once this review is concluded. */
  readonly nextHref?: string | null;
  readonly bank?: CommentBankPort;
  /** Asks for the text of an earlier version. */
  readonly readVersion?: (revision: number) => void;
};

export function teacherReview(data: ReviewData, { menuOptions = () => "", nextHref = null, bank, readVersion = () => {} }: Around = {}): TeacherReview {
  let closed = false;
  let finishWriting: () => Promise<void> = async () => {};
  const parts = (kit: ReaderKit): Partial<Parts> => {
    const { I, B, IB, btn, option, dlg, message, chapterName, content } = kit;
    // Null until read: an unread part is said to be unread, never shown as empty.
    let notes: readonly Note[] | null = null, read: ReadonlySet<string> | null = null, letter: Letter | null = null;
    let body = "", failed = false;
    let anchor: Anchor | null = null, editing: Note | null = null, draftType: NoteType = "personal", oldText = "", busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined, saving: Promise<boolean> = Promise.resolve(true);

    const saved = bank && phrases(kit, bank), changes = changesSince(kit, readVersion), remarks = nextRemark(kit);
    const chapters = () => kit.data().chapters;
    const chapterId = (i: number) => chapters()[i]?.id ?? chapters()[i]?.blocks[0] ?? "";
    const completed = (i: number) => read?.has(chapterId(i)) ?? false;
    /** The chapter after the last one read; none before the first and after the last mark. */
    const goOn = () => {
      const all = chapters().map((_, i) => i), rest = all.filter((i) => !completed(i));
      return rest.length === all.length ? undefined : rest.find((i) => i > (all.findLast(completed) ?? -1)) ?? rest[0];
    };
    const goOnLabel = (i: number) => "Nastavi: " + h(chapterName(chapters()[i]?.blocks[0]));
    const readCount = () => chapters().filter((_, i) => completed(i)).length;
    const place = (note: Note): Placed => {
      const id = note.anchor.nodeId, found = resolveCommentAnchor(note.anchor, id, content(id));
      return { note, anchor: "start" in found ? { block: id, start: found.start, end: found.end, quote: note.anchor.quote } : null };
    };
    const placed = () => (notes ?? []).map(place);
    const at = (id: string) => placed().filter((n) => n.note.anchor.nodeId === id);
    const feedback = () => (notes ?? []).filter((n) => n.type === "feedback");
    const finalDone = () => !!letter?.published && letter.published.text === body.normalize("NFC") && feedback().every((n) => n.shared);
    const pick = (id: string) => notes?.find((n) => n.id === id) ?? null;
    const redraw = () => { if (!closed) kit.redraw(); };
    const refused = (got: { readonly fault: Fault }) => message(FAULTS[got.fault], got.fault !== "unavailable");

    async function load() {
      // A part already read stays: a second attempt must not take back what was changed since.
      const kept = <T,>(value: T | null, ask: () => Promise<Answer<T>>): Promise<Answer<T>> => (value === null ? ask() : Promise.resolve({ ok: true, value }));
      const [n, r, l] = await Promise.all([kept(notes, data.notes), kept(read, data.readChapters), kept(letter, data.letter)]);
      if (closed) return;
      if (n.ok) notes ??= n.value;
      if (r.ok) read ??= r.value;
      if (l.ok && !letter) { letter = l.value; body = l.value.draft?.text ?? l.value.published?.text ?? ""; }
      failed = !n.ok || !r.ok || !l.ok;
      redraw();
      const next = goOn();
      if (r.ok && next !== undefined && kit.mode() === "read" && kit.atStart()) kit.offer("jump:" + next, goOnLabel(next), "BookOpen");
      const lost = [n, r, l].find((x): x is Extract<Answer<never>, { ok: false }> => !x.ok);
      if (lost) message(lost.fault === "signedOut" ? FAULTS.signedOut : "Bilješke i osvrt nisu se učitali do kraja.", lost.fault === "signedOut");
    }

    const again = () => { if (failed) { failed = false; kit.renderSide(); void load(); } };

    // One save at a time: each carries the revision the one before it returned.
    function saveLetter(): Promise<boolean> {
      clearTimeout(timer); timer = undefined;
      saving = saving.then(async () => {
        if (!letter || body === (letter.draft?.text ?? "")) return true;
        const text = body, got = await data.saveLetter(text, letter.draft?.rev ?? null);
        if (got.ok) letter = got.value;
        const auto = kit.popup.querySelector("#auto");
        if (auto && !closed) auto.textContent = got.ok ? "Nacrt je spremljen. Student ga ne vidi." : FAULTS[got.fault];
        return got.ok;
      });
      return saving;
    }
    function writeLetter(text: string) {
      body = text; kit.mast();
      clearTimeout(timer); timer = setTimeout(() => void saveLetter(), SAVE_AFTER);
    }
    finishWriting = async () => { if (timer !== undefined) await saveLetter(); };

    async function readChapter(i: number) {
      if (!read) { again(); return message("Učitavam oznake čitanja."); }
      const before = read, was = completed(i), next = new Set(before);
      if (was) next.delete(chapterId(i)); else next.add(chapterId(i));
      const inToc = !!document.activeElement?.classList.contains("fr-check");
      const show = () => {
        redraw();
        if (inToc) document.querySelector<HTMLElement>(`#rail [data-act="read:${i}"]`)?.focus({ preventScroll: true });
      };
      read = next; show();
      message(was ? "Uklonjena je oznaka čitanja." : readCount() === chapters().length ? "Sva su poglavlja pročitana." : chapterName(chapters()[i]?.blocks[0]) + ", pročitano");
      const got = await data.markChapters(next);
      if (closed || read !== next) return;
      if (!got.ok) { read = before; show(); refused(got); }
    }

    function noteBox({ note, anchor: a }: Placed) {
      return `<section class="fr-record"><div class="fr-between"><span class="fr-tag">${I(note.type === "personal" ? "LockKeyhole" : "Feather", 15)} ${TYPES[note.type]}</span>
 ${IB("edit:" + note.id, "Pencil", "Uredi bilješku", 15)}</div>
 ${a ? btn("locate:" + note.id, h(note.anchor.quote), "fr-quote") : `<blockquote class="fr-quote">${h(note.anchor.quote)}</blockquote>`}<p>${lines(note.text)}</p>
 <div class="fr-between"><small>${h(chapterName(note.anchor.nodeId))}</small>${a ? B("locate:" + note.id, "U radu", "ScanText", "quiet") : ""}</div></section>`;
    }
    function panelBody() {
      if (kit.panel() === "remarks") return remarks.button() + kit.panelBody();
      if (kit.panel() !== "notes") return kit.panelBody();
      if (!notes) return `<div class="fr-stack"><p class="fr-fine" role="status">${failed ? "Bilješke se nisu učitale." : "Učitavam bilješke."}</p>${failed ? B("again", "Pokušaj ponovno", "", "secondary") : ""}</div>`;
      return `<div class="fr-stack">${B("new", "Dodaj bilješku", "Plus", "secondary")}${placed().map(noteBox).join("")
        || '<p class="fr-fine">Označi rečenicu u radu ili odaberi odlomak. Uz njega možeš spremiti privatnu bilješku ili osvrt.</p>'}</div>`;
    }
    function atBlock(id: string) {
      const list = at(id), threads = kit.linked(id);
      if (!threads.length && !list.length) return edit(kit.paragraph(id));
      dlg(h(chapterName(id)) + ", uz tekst", `<div class="fr-stack">${list.map(noteBox).join("")}${threads.map((c) => kit.commentBox(c)).join("")}</div>`,
        B("passage:" + id, "U radu", "ScanText", "soft") + B("note:" + id, "Dodaj bilješku", "Plus", "primary"));
    }
    function newNote() {
      const active = kit.activeChapter(), order = [chapters()[active], ...chapters().filter((_, i) => i !== active)];
      dlg("Odaberi odlomak", `<div class="fr-picker">${order.flatMap((c) => c?.blocks ?? []).filter((id) => content(id))
        .map((id) => btn("note:" + id, `<strong>${h(chapterName(id))}</strong><span>${h(content(id))}</span>`, "fr-pick")).join("")}</div>`);
    }
    function edit(a: Anchor | null, type: NoteType = "personal", n: Note | null = null, txt?: string) {
      if (!notes) { again(); return message("Učitavam bilješke."); }
      if (!n && !kit.validAnchor(a)) return message("Prvo odaberi tekst u predanoj verziji.");
      anchor = a; editing = n; draftType = type;
      const text = txt ?? n?.text ?? "", quote = a?.quote ?? n?.anchor.quote ?? "", block = a?.block ?? n?.anchor.nodeId;
      dlg(n ? "Uredi bilješku" : "Dodaj uz tekst", `<div class="fr-stack"><div class="fr-caption">${h(chapterName(block))}, V${kit.data().revision}</div><blockquote class="fr-quote">${h(quote)}</blockquote>
 <div class="fr-types">${(Object.keys(TYPES) as NoteType[]).map((id) => B("type:" + id, TYPES[id], id === "personal" ? "LockKeyhole" : "Feather", "fr-type", 'aria-pressed="' + (id === type) + '"')).join("")}</div>
 <label class="fr-field">${type === "personal" ? "Samo za mene" : "Povratna informacija"}<textarea rows="4" id="entry" data-first placeholder="Upiši tekst…" maxlength="${NOTE_LIMIT}">${h(text)}</textarea></label>
 <small class="fr-fine">${type === "personal" ? "Vidiš je samo ti." : n?.shared ? "Student prestaje vidjeti ovaj osvrt dok ponovno ne zaključiš pregled." : "Student ga vidi tek kad zaključiš pregled."}</small>${saved ? `<div class="fr-row">${saved.button()}</div>` : ""}</div>`,
      (n ? IB("erase", "Trash2", "Izbriši bilješku") : "") + B("dismiss", "Odustani", "", "soft") + B("keep", "Spremi bilješku", "Check", "primary", text.trim() ? "" : "disabled"));
    }
    const entry = () => kit.popup.querySelector<HTMLTextAreaElement>("#entry");
    async function keep() {
      const text = entry()?.value.trim().normalize("NFC") ?? "";
      if (!text || busy || !notes) return;
      const note = editing, type = draftType, a = anchor;
      if (note && note.text === text && note.type === type) return kit.popup.close();
      busy = true;
      const got = note ? await data.changeNote(note, { type, text })
        : a && kit.validAnchor(a) ? await data.addNote(type, textAnchor(a), text) : null;
      busy = false;
      if (closed || !got) return;
      // The dialog stays open with the text, so a refused note is not lost.
      if (!got.ok) return refused(got);
      notes = note ? notes.map((n) => (n.id === note.id ? got.value : n)) : [got.value, ...notes];
      kit.popup.close(); kit.openPanel("notes"); getSelection()?.removeAllRanges();
      const where = place(got.value).anchor;
      if (where) kit.locateAnchor(where);
      redraw();
      message(type === "personal" ? "Privatna bilješka je spremljena." : "Dodano u nacrt završnog osvrta.");
    }
    const textAnchor = (a: Anchor): TextAnchor =>
      createTextAnchor({ nodeId: a.block as TextAnchor["nodeId"], nodeText: content(a.block), start: a.start, end: a.end });
    async function eraseNow() {
      const note = editing;
      if (!note || busy) return;
      busy = true; const got = await data.removeNote(note); busy = false;
      if (closed) return;
      if (!got.ok) return refused(got);
      notes = (notes ?? []).filter((n) => n.id !== note.id); editing = null;
      kit.popup.close(); kit.clearHighlight(); redraw();
    }

    function showReview() {
      if (!letter || !notes) { again(); return message("Učitavam osvrt."); }
      const items = placed().filter((n) => n.note.type === "feedback"), own = notes.length - items.length, { student, revision } = kit.data();
      dlg("Završni osvrt", `<div class="fr-stack"><div class="fr-summarybadge">${I("BookCheck", 22)}<span><b>${h(student)}, V${revision}</b><small>Pročitana poglavlja: ${read ? readCount() + " od " + chapters().length : "nije učitano"}</small></span></div>
 <label class="fr-field">Poruka studentu<textarea id="reflection" data-first rows="5" maxlength="${LETTER_LIMIT}" placeholder="Što želiš istaknuti nakon čitanja rada?">${h(body)}</textarea></label>
 <div class="fr-fine" id="auto" role="status">${finalDone() ? "Pregled je zaključen. Student vidi ovaj osvrt." : "Nacrt se sprema sam. Student ga ne vidi dok ne zaključiš pregled."}</div>${saved ? `<div class="fr-row">${saved.button()}</div>` : ""}
 <div class="fr-between"><strong>Uz tekst: ${items.length}</strong>${B("new", "Dodaj", "Plus", "quiet")}</div>
 ${items.map(noteBox).join("")}
 <div class="fr-fine">${I("LockKeyhole", 15)} Privatne bilješke (${own}) ostaju izvan osvrta. Službenu ocjenu upisujete zasebno u Merlinu ili ISVU-u.</div></div>`,
      B("dismiss", "Natrag na rad", "", "soft") + B("check", "Pregledaj kao student", "Eye", "primary"), "fr-modalwide");
    }
    function preview(draft = false) {
      const { title, student, teacher, revision } = kit.data();
      const text = draft ? body : letter?.published?.text ?? "";
      const items = placed().filter((n) => n.note.type === "feedback" && (draft || n.note.shared));
      const ready = text.trim() !== "";
      dlg(draft ? "Provjera osvrta" : "Prikaz studenta", `<div class="fr-stack">
 <div class="fr-proofread"><div class="fr-eyebrow"><em></em> ${draft ? "Nacrt za studenta" : "Predana verzija " + revision}</div><h3>${h(title)}</h3><span>${h(student)}, V${revision}</span></div>
 <div class="fr-fine">${draft ? "Ovako će student vidjeti osvrt nakon što zaključiš pregled." : "Student vidi isti zaključani tekst, podatke o predaji i dosadašnje razgovore."}</div>
 ${ready ? `<h3>Završni osvrt${teacher ? ", " + h(teacher) : ""}</h3><p class="fr-letter">${lines(text)}</p>${items.map(({ note }) => `<div class="fr-record"><b>${TYPES[note.type]}, ${h(chapterName(note.anchor.nodeId))}</b><blockquote class="fr-quote">${h(note.anchor.quote)}</blockquote><p>${lines(note.text)}</p></div>`).join("")}`
        : `<p>${draft ? "Dodaj poruku studentu. Bez nje se osvrt ne može objaviti." : letter ? "Završni osvrt još nije dostupan studentu." : "Osvrt se nije učitao."}</p>`}</div>`,
      draft ? B("review", "Uredi", "", "soft") + (finalDone() ? B("dismiss", "Gotovo", "Check", "primary") : B("finish", letter?.published ? "Ažuriraj osvrt" : "Zaključi pregled", "Check", "primary", ready ? "" : "disabled"))
        : (ready ? B("shared", "Preuzmi osvrt", "FileDown", "secondary") : "") + B("dismiss", "Zatvori", "", "soft"), "fr-modalwide");
    }
    /** The review the student has, never the draft. */
    function saveReview() {
      if (!letter?.published) return;
      const items = placed().filter((n) => n.note.type === "feedback" && n.note.shared)
        .map(({ note }) => ({ chapter: chapterName(note.anchor.nodeId), quote: note.anchor.quote, text: note.text }));
      savePage(reviewPage(kit.data(), letter.published.text, items), "Osvrt", kit.data().revision);
      message("Osvrt je preuzet.");
    }
    async function finish() {
      if (busy || !notes || !letter) return;
      busy = true;
      const saved = await saveLetter(), rev = letter.draft?.rev;
      const got = saved && rev !== undefined ? await concludeReview(data, rev, notes) : null;
      busy = false;
      if (closed) return;
      if (!got) return message(FAULTS[saved ? "unavailable" : "conflict"], true);
      if (!got.ok) return refused(got);
      letter = got.value.letter; notes = got.value.notes;
      redraw();
      const left = got.value.left.length;
      dlg(left ? "Osvrt je objavljen djelomično" : "Pregled zaključen", `<div class="fr-stack"><div class="fr-summarybadge">${I("CircleCheck", 26)}<span><b>Osvrt za studenta</b><small>Poruka je dostupna studentu.</small></span></div><p>${left
        ? "Osvrti uz tekst koje student još ne vidi: " + left + ". Pokušaj ponovno." : "Predani rad ostaje zaključan."}</p>
 ${B("preview", "Pogledaj prikaz studenta", "Eye", "secondary")}</div>`, B(left ? "finish" : "shared", left ? "Pokušaj ponovno" : "Preuzmi osvrt", left ? "" : "FileDown", "soft") + (!left && nextHref
        ? B("dismiss", "Gotovo", "", "soft") + `<a class="fr-linkbtn primary" href="${h(nextHref)}">Sljedeći rad ${I("ArrowRight")}</a>` : B("dismiss", "Gotovo", "Check", "primary")));
    }

    void load();
    return {
      tabs: () => [["contents", "Sadržaj", "ListTree"], ["remarks", "Komentari", "MessagesSquare", kit.data().comments.filter((c) => !c.resolved).length], ["notes", "Bilješke", "NotebookPen", notes?.length]],
      mainAction: () => { const done = finalDone(); return B("review", done ? "Pregled završen" : "Završni osvrt", done ? "CircleCheck" : "Feather", "primary fr-mainact"); },
      para: (id) => {
        // A table or a figure has no text a note could name.
        if (!content(id)) return `<div class="fr-para">${kit.holder(id)}</div>`;
        const list = at(id), voices = kit.linked(id), n = list.length + voices.length;
        const icon = list.length ? "NotebookPen" : voices.length ? "MessageSquareText" : "Plus";
        return `<div class="fr-para">${changes.sign(id)}${kit.holder(id)}
 <div class="fr-margin">${btn("at:" + id, I(icon, 16) + (n > 1 ? "<span>" + n + "</span>" : ""), "fr-pin " + (list.length ? "is-note" : voices.length ? "is-voice" : "empty"), (n ? "Bilješke i komentari" : "Dodaj bilješku") + ", " + chapterName(id))}</div></div>`;
      },
      marks: (id) => at(id).flatMap(({ note, anchor: a }) => (a ? [{ anchor: a, key: note.id, className: "fr-" + note.type }] : [])),
      chapterTools: (i) => { const first = chapters()[i]?.blocks[0]; return first ? IB("note:" + first, "SquarePen", "Bilješka uz poglavlje " + chapterName(first), 18) : ""; },
      endChapter: (i) => {
        const ok = completed(i);
        return `<div class="fr-end">${B("read:" + i, ok ? "Pročitano" : "Označi kao pročitano", ok ? "CircleCheck" : "Circle", "fr-endmark" + (ok ? " on" : ""), 'aria-pressed="' + ok + '"')}
 ${i === chapters().length - 1 ? B("review", "Završni osvrt", "Feather", "fr-endmark") : ""}</div>`;
      },
      tocTools: (i) => {
        const done = completed(i);
        return btn("read:" + i, I(done ? "CircleCheck" : "Circle", 17), "fr-check" + (done ? " done" : ""), "Pročitano, " + (chapterName(chapters()[i]?.blocks[0])), 'aria-pressed="' + done + '"');
      },
      tocFoot: () => `<div class="fr-progress"><div class="fr-between"><span>Pročitano</span><b>${read ? readCount() + " od " + chapters().length : failed ? "Nije učitano" : "Učitavam"}</b></div>
 <div class="fr-track">${chapters().map((_, i) => `<i class="${completed(i) ? "done" : ""}"></i>`).join("")}</div>${goOn() === undefined ? "" : B("jump:" + goOn(), goOnLabel(goOn()!), "BookOpen", "quiet")}</div>`,
      panelBody,
      barTools: changes.barTools,
      commentNote: changes.commentNote,
      key: (key, back) => { if (key !== "k") return false; remarks.go(back); return true; },
      foot: () => B("preview", "Prikaz studenta", "Eye", "soft"),
      selectionTools: () => B("sel:personal", "Bilješka", "LockKeyhole", "soft") + B("sel:feedback", "Osvrt", "Feather", "soft"),
      atBlock,
      menuFirst: () => option("preview", "Eye", "Prikaz studenta", "Objavljeni osvrt i podaci o radu"),
      menuOptions: () => menuOptions(kit),
      downloadOptions: () => (letter?.published ? option("shared", "Feather", "Završni osvrt", "Osvrt koji student vidi") : ""),
      input: (field) => {
        saved?.input(field);
        if (field.id === "entry") { const save = kit.popup.querySelector<HTMLButtonElement>('[data-act="keep"]'); if (save) save.disabled = !field.value.trim(); }
        if (field.id === "reflection") writeLetter(field.value);
      },
      perform: (a, k) => {
        if (a === "read") void readChapter(Number(k));
        if (a === "sel") { const captured = kit.captured(); if (captured) { edit(captured, k === "feedback" ? "feedback" : "personal"); getSelection()?.removeAllRanges(); } }
        if (a === "note") edit(kit.paragraph(k));
        if (a === "new") newNote();
        if (a === "edit") { const n = pick(k); if (n) edit(place(n).anchor, n.type, n); }
        if (a === "locate") { const n = pick(k); if (n) kit.locateAnchor(place(n).anchor); }
        if (a === "type") edit(anchor, k === "feedback" ? "feedback" : "personal", editing, entry()?.value);
        if (a === "phrases") {
          const field = entry();
          if (field) saved?.open(field.value, NOTE_LIMIT, (text) => edit(anchor, draftType, editing, text));
          else saved?.open(body, LETTER_LIMIT, (text) => { if (text !== body) writeLetter(text); showReview(); });
        }
        saved?.perform(a, k); changes.perform(a, k, "");
        if (a === "nextRemark") remarks.go();
        if (a === "keep") void keep();
        if (a === "erase") {
          oldText = entry()?.value ?? "";
          dlg("Izbrisati bilješku?", `<p>${editing?.shared ? "Bilješka se briše i student je više neće vidjeti." : "Bilješka se briše iz ovog pregleda."} Predana verzija ostaje ista.</p>`,
            B("cancelErase", "Odustani", "", "soft") + B("eraseNow", "Izbriši", "Trash2", "primary"));
        }
        if (a === "cancelErase") edit(anchor, draftType, editing, oldText);
        if (a === "eraseNow") void eraseNow();
        if (a === "review") showReview();
        if (a === "check") preview(true);
        if (a === "preview") preview(false);
        if (a === "again") again();
        if (a === "shared") saveReview();
        if (a === "finish") void finish();
      },
    };
  };
  return { parts, close: async () => { const written = finishWriting(); closed = true; await written; } };
}
