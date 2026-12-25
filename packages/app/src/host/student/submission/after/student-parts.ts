// What the student's prototype puts in place of the shared one (docs/uzori/predani-rad/student.js, from the line
// "studentski prikaz" on). The functions keep their names and markup; the changes are listed in the README there.
// Every value from the server goes through kit.esc or a kit function that escapes it.
import type { Parts, ReaderKit } from "../../../submitted/reader";
import { counted, placesOf, type Anchor, type ReaderComment } from "../../../submitted/reader-model";

export type StudentState = "ceka" | "osvrt" | "dorada";
export type StudentScreen = {
  readonly state: StudentState;
  /** One sentence on where the work stands. */
  readonly about: string;
  readonly submittedAt: string;
  readonly conclusion: { readonly body: string; readonly at: string } | null;
  readonly tasks: readonly { readonly id: string; readonly text: string; readonly anchor: Anchor | null }[];
  readonly replayHref: string | null;
  /** What could not be read, so the screen says so instead of showing nothing. */
  readonly unread: { readonly text: boolean; readonly standing: boolean; readonly history: boolean; readonly comments: boolean; readonly tasks: boolean };
};
export type StudentActions = {
  readonly screen: () => StudentScreen;
  /** Null when the reply was sent, otherwise why not. */
  readonly reply: (thread: string, text: string) => Promise<string | null>;
  /** Reads again what could not be read, and says so when something is still missing. */
  readonly refresh: () => void;
  readonly saveConclusion: () => void;
  readonly openEditor: () => void;
  /** The replay of the submitted version at the paragraph of a comment; null when there is no replay to open. */
  readonly replayOf: (thread: string, block: string) => string | null;
  /** Withdrawal, attachments, grade, instructions and how the work came about: what the prototype has no place for. */
  readonly openMore: () => void;
  readonly worksHref: string;
};

const NASLOV = { ceka: "Rad je predan", osvrt: "Osvrt je stigao", dorada: "Zatražena je dorada" } as const;
const MAX_REPLY = 2000;

export const studentParts = (act: StudentActions) => (kit: ReaderKit): Partial<Parts> => {
  const { esc: h, I, B, btn, option, dlg, message, chapterName, validAnchor, linked } = kit;
  const s = act.screen;
  const nacrti: Record<string, string> = {};
  const sending = new Set<string>();
  /** The paragraph whose comments the window shows; a comment may stand at several. */
  let opened: string | null = null;
  const body = kit.popup.parentElement!;
  const teacher = () => kit.data().teacher || "Nastavnik";
  const unresolved = () => kit.data().comments.filter((c) => !c.resolved).length;
  if (s().state === "dorada") kit.openPanel("fixes");
  if (s().state === "osvrt") kit.openPanel("letter");

  function commentBox(c: ReturnType<ReaderKit["linked"]>[number]) {
    const a = placesOf(c).find(validAnchor), t = nacrti[c.id], busy = sending.has(c.id), replay = a && act.replayOf(c.id, a.block);
    return `<section class="fr-record" data-kom="${h(c.id)}"><span class="fr-tag">${I(c.resolved ? "CheckCheck" : "MessagesSquare", 15)} ${h(chapterName(c.anchor?.block))}, ${c.resolved ? "riješeno" : "otvoreno"}</span>
 ${a ? btn("remark:" + c.id, h(a.quote), "fr-quote") : ""}<p>${h(c.body)}</p>
 ${c.replies.map((r) => `<p class="fr-reply"><strong>${h(r.who)}</strong> ${h(r.text)}</p>`).join("")}
 ${t !== undefined ? `<label class="fr-field">Tvoj odgovor<textarea rows="3" data-odgovor="${h(c.id)}" maxlength="${MAX_REPLY}"${busy ? " readonly" : ""}>${h(t)}</textarea></label><div class="fr-row">${B("salji:" + c.id, "Pošalji odgovor", "Check", "primary", t.trim() && !busy ? "" : "disabled")}${B("odustani:" + c.id, "Odustani", "", "quiet", busy ? "disabled" : "")}</div>`
      : `<div class="fr-row">${c.resolved ? "" : B("odgovori:" + c.id, "Odgovori", "MessageSquareText", "quiet")}${a ? B("remark:" + c.id, "U radu", "ScanText", "quiet") : ""}${replay ? `<a class="quiet st-link" href="${h(replay)}">${I("CirclePlay")}Reprodukcija</a>` : ""}</div>`}</section>`;
  }
  function receiptCard() {
    const { state, about, submittedAt, unread } = s();
    return `<section class="fr-proof"><div class="fr-between"><h2>${NASLOV[state]}</h2><span class="fr-status">${I("LockKeyhole", 15)} Zaključano</span></div>
 <div class="fr-dateline">${I("CalendarDays", 16)} ${h(submittedAt)}</div>
 <p class="st-opis">${h(about)}</p>${unread.standing || unread.history ? B("osvjezi", "Pokušaj ponovno", "", "quiet") : ""}
 ${kit.timeline()}
 <div class="fr-row st-potvrda">${B("proof", "Preuzmi potvrdu", "FileDown", "secondary")}${B("view:receipt", "Podaci o predaji", "", "quiet")}</div></section>`;
  }
  const failed = (text: string) => `<div class="fr-stack"><p class="fr-fine" role="status">${text}</p>${B("osvjezi", "Pokušaj ponovno", "", "secondary")}</div>`;
  function osvrtTijelo() {
    const p = s().conclusion;
    return p ? `<div class="fr-stack"><div class="st-pismo"><b>${h(teacher())}</b><small>${h(p.at)}</small><p class="fr-letter">${h(p.body).replace(/\n/g, "<br>")}</p></div>
 ${B("shared", "Preuzmi osvrt", "FileDown", "secondary fr-w100")}</div>` : "";
  }
  function doradaTijelo() {
    const { tasks: l, unread } = s(), next = B("nastavi", "Nastavi pisati", "SquarePen", "secondary fr-w100");
    if (unread.tasks) return failed("Popis za doradu trenutačno nije moguće učitati.") + next;
    if (!l.length) return `<div class="fr-stack"><p class="fr-fine">Nastavnik nije izdvojio pojedinačne izmjene. Pogledaj komentare.</p>${next}</div>`;
    return `<div class="fr-stack"><p class="fr-fine">Nastavnik traži ${counted(l.length, "izmjenu", "izmjene", "izmjena")}. Odaberi stavku i otvorit će se mjesto u radu.</p><ol class="st-popis">${l.map((c, i) => {
      const row = `<span class="fr-num">${i + 1}.</span><span><b>${h(c.text)}</b><small>${h(chapterName(c.anchor?.block))}</small></span>`;
      return `<li>${validAnchor(c.anchor) ? btn("stavka:" + i, row, "st-stavka") : `<div class="st-stavka">${row}</div>`}</li>`;
    }).join("")}</ol>
 ${next}</div>`;
  }
  function osvjezi(id: string) {
    kit.renderSide();
    const shown = kit.popup.open ? [...kit.popup.querySelectorAll<HTMLElement>("[data-kom]")].map((x) => x.dataset.kom!) : [];
    if (opened && shown.length) atBlock(opened, shown);
    const field = (kit.popup.open ? kit.popup : body).querySelector<HTMLTextAreaElement>(`[data-odgovor="${CSS.escape(id)}"]`);
    field?.focus(); field?.setSelectionRange(field.value.length, field.value.length);
  }
  function atBlock(id: string, shown: readonly string[] = []) {
    const open = linked(id), here = (c: ReaderComment) => placesOf(c).some((a) => a.block === id && validAnchor(a));
    const t = kit.data().comments.filter((c) => open.includes(c) || (shown.includes(c.id) && here(c))); if (!t.length) return;
    opened = id;
    dlg(h(chapterName(id)) + ", komentari", `<div class="fr-stack">${t.map(commentBox).join("")}</div>`, B("dismiss", "Zatvori", "", "soft"));
  }
  async function salji(id: string) {
    const text = nacrti[id]?.trim();
    if (!text || sending.has(id)) return;
    sending.add(id); osvjezi(id);
    const refused = await act.reply(id, text).catch(() => "Odgovor nije poslan. Pokušaj ponovno.");
    sending.delete(id);
    if (!body.contains(kit.popup)) return;
    if (refused === null) delete nacrti[id];
    osvjezi(id); message(refused ?? "Odgovor je poslan.", refused !== null);
  }
  // One slot, so a second start of the screen in the same element replaces it instead of adding another.
  body.oninput = (e) => {
    const field = e.target as HTMLTextAreaElement, id = field.dataset?.odgovor; if (!id) return;
    nacrti[id] = field.value;
    const send = field.closest(".fr-record")?.querySelector<HTMLButtonElement>('[data-act^="salji"]');
    if (send) send.disabled = !field.value.trim();
  };

  return {
    tabs: () => [["contents", "Sadržaj", "ListTree"], ["remarks", "Komentari", "MessagesSquare", unresolved()],
      ...(s().state === "osvrt" ? [["letter", "Osvrt", "Feather"] as const] : []),
      ...(s().state === "dorada" ? [["fixes", "Dorada", "SquarePen", s().tasks.length] as const] : [])],
    // The side panel has room for the full name; the pocket under it does not.
    pills: () => (kit.panel() === "info" ? "" : kit.pills().replace(">Dorada<", ">Za doradu<")),
    mainAction: () => s().state === "osvrt" ? B("panel:letter", "Pročitaj osvrt", "Feather", "primary fr-mainact")
      : s().state === "dorada" ? B("nastavi", "Nastavi pisati", "SquarePen", "primary fr-mainact") : B("view:receipt", "Potvrda predaje", "FileCheck2", "primary fr-mainact"),
    beforeSheet: () => `<div class="st-vrh"><div><b>${NASLOV[s().state]}</b><span>${h(s().submittedAt)}, verzija ${kit.data().revision}</span></div>${s().state === "ceka" ? "" : B("view:receipt", "Potvrda predaje", "FileCheck2", "fr-endmark")}</div>${s().unread.text
      ? `<div class="fr-stack"><p role="alert">Predani tekst se trenutačno ne može pročitati.</p>${B("osvjezi", "Pokušaj ponovno", "", "secondary")}</div>` : ""}`,
    receiptCard, commentBox, atBlock,
    panelBody: () => {
      const panel = kit.panel();
      if (panel === "letter") return osvrtTijelo();
      if (panel === "fixes") return doradaTijelo();
      if (panel === "remarks") return s().unread.comments ? failed("Komentare trenutačno nije moguće učitati.") : kit.remarks();
      return panel === "contents" ? kit.toc() : receiptCard();
    },
    foot: () => { const to = s().replayHref; return to ? `<a class="soft st-link" href="${h(to)}">${I("CirclePlay")}Reprodukcija</a>` : ""; },
    menuOptions: () => {
      const to = s().replayHref;
      return option("more", "NotebookPen", "Uz predaju", "Povlačenje, prilozi, ocjena, upute i nastanak rada") + (to ? `<a href="${h(to)}" class="fr-navrow">${I("CirclePlay", 21)}<span><b>Reprodukcija</b><small>Kako je tekst nastajao</small></span></a>` : "") +
        `<a href="${h(act.worksHref)}" class="fr-navrow">${I("Undo2", 21)}<span><b>Moji radovi</b><small>Izlaz iz predanog rada</small></span></a>`;
    },
    downloadOptions: () => s().conclusion ? option("shared", "Feather", "Završni osvrt", "Osvrt nastavnika") : "",
    perform: (a, k) => {
      if (a === "odgovori") { nacrti[k] = ""; osvjezi(k); }
      if (a === "odustani") { delete nacrti[k]; osvjezi(k); }
      if (a === "salji") void salji(k);
      if (a === "stavka") kit.locateAnchor(s().tasks[Number(k)]?.anchor);
      if (a === "osvjezi") act.refresh();
      if (a === "shared") { if (kit.popup.open) kit.popup.close(); act.saveConclusion(); }
      if (a === "nastavi") dlg("Nastavi pisati", `<div class="fr-stack"><p>Otvara se editor s tekstom verzije ${kit.data().revision} i popisom izmjena uz njega.</p><p class="fr-fine">Predana verzija ${kit.data().revision} ostaje zaključana. Kad završiš, predaješ novu verziju.</p></div>`,
        B("dismiss", "Odustani", "", "soft") + B("editor", "Otvori editor", "SquarePen", "primary"));
      if (a === "more") { if (kit.popup.open) kit.popup.close(); act.openMore(); }
      if (a === "editor") { kit.popup.close(); act.openEditor(); }
    },
  };
};
