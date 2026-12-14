// Signed teacher wording in the comparison copy of the ZIP only.
export function adapt({ n, j, code }) {
  if (n === 13) {
    // Use the fixture identifier only where the ZIP repeats its own generated code.
    const header = [...document.querySelectorAll(".as-badge")].find(el => /^Rad R-[A-Z0-9]{4}$/.test(el.textContent.trim()));
    const index = document.querySelector(".as-read > .as-index");
    const original = header?.textContent.trim().slice(4);
    if (/^R-[A-Z0-9]{4}$/.test(code) && original && index?.textContent.trim().startsWith(original + " ")) {
      for (const el of [header, index]) {
        const text = [...el.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.data.includes(original));
        text.data = text.data.replace(original, code);
      }
    }
    const field = document.querySelector("#as-blind-note");
    const card = field.closest("aside");
    const prompt = card.nextElementSibling.querySelector("p.d-note");
    if (prompt?.textContent === "Odaberi odlomak u tekstu i napiši osvrt bez potpisa.") {
      prompt.textContent = "Odaberi odlomak i napiši privatni nacrt.";
    }
    if (j === 2 || j === 4) {
      const badge = card.querySelector(".as-badge");
      if (badge.textContent.trim() === "Bez potpisa") {
        badge.innerHTML = window.D30.icon("UserRound", 14) + "Komentar ima tvoje ime";
      }
    }
  }
  if (n === 23 && j === 1) {
    const note = document.querySelector('[data-do="as-submit"] + .d-note');
    if (note.textContent.trim() === "Usporedba se prikazuje tek nakon obje potvrde za ovaj kriterij.") {
      const label = document.createElement("span");
      label.append(...note.childNodes);
      // Reserve both message heights as the form switches from intro to privacy.
      const intro = label.cloneNode(true);
      intro.style.cssText = "grid-area:1/1;visibility:hidden";
      label.style.gridArea = "1/1";
      label.lastChild.textContent = " Privatna procjena. Usporedba nakon obje potvrde.";
      note.style.display = "grid";
      note.append(intro, label);
    }
  }
  if (n === 23 && j === 2) {
    const count = document.querySelector(".as-rail .d-note");
    count.textContent = count.textContent.replace(/ predano$/, " procijenjeno");
    for (const label of document.querySelectorAll(".as-nav small")) {
      label.textContent = label.textContent.replace(/^Predano/, "Privatna procjena");
    }
    const note = document.querySelector('.as-rubric aside .as-text + p.d-note');
    if (note.textContent === "Tvoja je procjena predana. Druga će biti vidljiva kad obje strane potvrde ovaj kriterij.") {
      note.textContent = "Privatna procjena. Za odgovor studenta vrati rad na doradu.";
    }
  }
}
