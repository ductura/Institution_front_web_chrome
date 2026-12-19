// Visual reference for a private teacher passport. Keep ZIP entries, counts,
// chapter links and form values intact. The ZIP does not send comments.
export function adapt({ n, j }) {
  if (n !== 60) return;
  const panel = document.querySelector(".wt-passport");
  if (!panel) throw new Error("Missing passport in reference step " + j);

  const count = panel.querySelector(".wt-band .d-row span:last-child");
  count.textContent = count.textContent.replace(/^Javni zapisi · /, "Privatni zapisi · ");
  const label = panel.querySelector('label[for="wt-entry"] span');
  if (label?.textContent === "Javni zapis") label.textContent = "Privatni zapis";
  const notes = new Map([
    ["Zapis će biti vidljiv objema ulogama i u izvozu. Izostavi osobne podatke, privatne bilješke i povjerljive sadržaje.",
      "Zapis ostaje privatan u Studiju i ulazi u izvoz putovnice. Student ga vidi samo ako mu pošalješ komentar."],
    ["Inačice dolaze iz editora. Zajedničke odluke prikazane su po etapama. U izvoz ulaze sve etape bez teksta rada, privatnih bilješki i snimki.",
      "Inačice odgovaraju predajama rada. U izvoz ulaze sve etape i privatni zapisi iz putovnice. Provjeri sadržaj prije dijeljenja datoteke."],
    ["Nema zajedničkih odluka za ovaj rad.", "Nema zapisa o dogovorima i odlukama."],
    ["Nema javnih zapisa o pripremi obrane.", "Nema zapisa o pripremi obrane."],
  ]);
  for (const note of panel.querySelectorAll(".wt-stage > .d-note, aside section > .d-note, .wt-track > .d-stack > .d-note")) {
    if (notes.has(note.textContent)) note.textContent = notes.get(note.textContent);
  }
  const toast = panel.closest(".d30").querySelector(".d-toast");
  if (toast?.textContent === "Zapis je dodan u putovnicu obiju uloga.") {
    toast.textContent = "Zapis je dodan u privatnu putovnicu.";
  }

  if (!document.getElementById("passport-reference-style")) {
    const style = document.createElement("style");
    style.id = "passport-reference-style";
    style.textContent = `
      .d30 .wt-passport .wt-entry > div:has(.wt-actions) {display:flex;align-items:center;gap:8px}
      .d30 .wt-passport .wt-actions {margin-inline-start:auto;flex:none;position:relative}
      .d30 .wt-passport .wt-actions > summary.d-btn {display:grid;place-items:center;list-style:none;padding:0;width:44px;min-height:44px}
      .d30 .wt-passport .wt-actions > div {position:absolute;right:0;top:calc(100% + 6px);width:min(230px,75vw);z-index:3}
      @media(min-width:1024px) { .d30 .wt-passport .wt-actions > summary.d-btn {min-height:39px} }
      @media(max-width:760px) { .d30 .wt-passport .wt-actions > summary.d-btn {min-height:43px} }
    `;
    document.head.append(style);
  }
  function addMenu(row, title, action) {
    if (row.querySelector(".wt-actions")) return;
    const menu = document.createElement("details");
    menu.className = "wt-actions";
    menu.setAttribute("name", "passport-actions");
    menu.innerHTML = `<summary class="d-btn">${window.D30.icon("Ellipsis")}</summary>
      <div class="d-card d-stack">${window.D30.button(action, "Pripremi komentar", "MessageSquareText", "soft")}
      <p class="d-note">Prije slanja pregledaj komentar za studenta.</p></div>`;
    menu.firstElementChild.title = title;
    menu.firstElementChild.setAttribute("aria-label", title);
    row.append(menu);
  }
  const draft = panel.querySelector(".wt-stage > .d-row");
  if (draft) addMenu(draft, "Radnje nacrta", "prepare-entry");
  // The signed sequence publishes one linked idea, then exports it.
  if (j === 3 || j === 4) {
    const entry = panel.querySelector(".wt-track .wt-entry:last-of-type");
    const jump = entry?.querySelector('[data-do="wt-jump"]');
    const title = entry?.querySelector("strong")?.textContent;
    if (jump && title === "Početna ideja" && entry.querySelector("p")) {
      addMenu(jump.parentElement, "Radnje zapisa · " + title + " · 1", "prepare-record");
    }
  }
}
