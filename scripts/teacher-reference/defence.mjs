// Adapt only visible practice/lock messages in the signed comparison copy.
export function adapt({ n, j }) {
  if ((n === 14 || n === 21) && j === 2 || n === 22 && j === 1) {
    for (const note of document.querySelectorAll(".d-row > p.d-note")) {
      if (note.textContent !== "Čeka se studentski odgovor." ||
          !note.nextElementSibling?.matches('[data-do="cc-role"]')) continue;
      // Preserve the ZIP's status column beside the role switch on wide cards.
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      if (note.parentElement.getBoundingClientRect().width >= 23 * rem) {
        note.style.width = getComputedStyle(note).width;
        note.style.lineHeight = "1.4";
        note.style.textWrap = "balance";
      }
      note.textContent = "Rad je predan. Vježba je privatna.";
    }
  }

  if (n === 25 && j === 1) {
    const form = document.querySelector("#cc-partner")?.closest(".d-stack");
    const note = form?.querySelector(":scope > p.d-note");
    if (note?.textContent === "U ovom primjeru uloge se izmjenjuju na uređaju.") {
      note.textContent = "Vježba je privatna. Pišeš oba prijedloga.";
      note.setAttribute("role", "status");
    }
  }

  if ([55, 56, 57].includes(n)) {
    for (const note of document.querySelectorAll(".cm-grid aside p.d-note")) {
      if (note.textContent === "U istom pregledniku otvori još jednu karticu s ovim radom ili mijenjaj ulogu u ovoj kartici.") {
        note.textContent = "U istom pregledniku otvori još jednu karticu s oglednim radom.";
      }
    }
    const start = document.querySelector('.cm-grid [data-do="cm-start"]');
    if (start?.textContent.trim() !== "Postavi pitanje") return;
    const lock = document.createElement("p");
    lock.className = "d-note";
    lock.title = "Predani rad je zaključan.";
    lock.innerHTML = window.D30.icon("LockKeyhole", 16);
    lock.append("Za odgovor studenta vrati rad na doradu.");
    lock.style.minHeight = matchMedia("(max-width:760px)").matches ? "43px" : "39px";
    lock.style.lineHeight = "1.4";
    lock.style.alignContent = "center";
    lock.querySelector("svg").style.cssText = "display:inline;vertical-align:text-bottom;margin-right:5px";
    start.closest(".d-row").replaceWith(lock);
  }
}
