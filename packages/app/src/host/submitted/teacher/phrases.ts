// The teacher's own comment bank inside the reader: a saved comment goes into the text being written.
import type { ReaderKit } from "../reader";
import { commentBankMessages as text } from "../../teacher/comment-bank/messages.hr";
import { insertIntoComment, recordUse, searchBank, type BankEntry, type CommentBankPort } from "../../teacher/comment-bank/model";

export function phrases(kit: ReaderKit, bank: CommentBankPort) {
  const { B, btn, dlg, esc: h, popup } = kit;
  let entries: readonly BankEntry[] | null = null, failed = false, query = "", asked = 0;
  let written = "", limit = 0, back: (value: string) => void = () => {};
  const shown = () => popup.open && !!popup.querySelector("#phrases");

  function list() {
    const place = popup.querySelector("#phrases");
    if (!place) return;
    const found = entries ? searchBank(entries, query) : [];
    place.innerHTML = failed ? `<div class="fr-stack"><p class="fr-fine" role="status">${text.bankUnavailable}</p>${B("phrasesAgain", text.retry, "", "secondary")}</div>`
      : !entries ? `<p class="fr-fine" role="status">${text.bankLoading}</p>`
        : !found.length ? `<p class="fr-fine" role="status">${entries.length ? text.noMatch : text.emptyBank}</p>`
          : `<div class="fr-picker">${found.map((e) => btn("phrase:" + e.id, `<strong>${h(e.title + (e.label ? ", " + e.label : ""))}</strong><span>${h(e.body)}</span>`, "fr-pick")).join("")}</div>`;
  }
  async function read() {
    const turn = ++asked;
    entries = null; failed = false; list();
    const got = await bank.read().catch(() => ({ kind: "unavailable" }) as const);
    if (turn !== asked) return;
    if (got.kind === "ready") entries = got.entries; else failed = true;
    list();
  }
  // Esc leads back to the text being written, not out of it.
  popup.addEventListener("cancel", (e) => { if (shown()) { e.preventDefault(); back(written); } });

  return {
    button: () => B("phrases", text.pickerOpen, "BookMarked", "quiet"),
    /** `done` draws the writing dialog again, with the text it should hold. */
    open(value: string, max: number, done: (value: string) => void) {
      written = value; limit = max; back = done; query = "";
      dlg(text.pickerTitle, `<div class="fr-stack"><input type="search" data-first id="phrase" aria-label="${text.search}" placeholder="${text.search}"><div id="phrases"></div></div>`,
        B("phrasesBack", "Natrag", "", "soft"));
      void read();
    },
    input(field: HTMLElement & { readonly value: string }) { if (field.id === "phrase") { query = field.value; list(); } },
    perform(a: string, k: string) {
      if (a === "phrasesAgain") void read();
      if (a === "phrasesBack") back(written);
      const entry = a === "phrase" ? entries?.find((e) => e.id === k) : undefined;
      if (entry) { back(insertIntoComment(written, entry.body, limit)); recordUse(bank, entry.id); }
    },
  };
}
