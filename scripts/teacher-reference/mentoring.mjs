// Adapt only the ZIP's publication notices for a signed, submitted paper.
// An unfamiliar prototype message is left intact so that drift stays visible.
export function adapt({ n, j }) {
  function replaceNotice(before, after) {
    const notice = [...document.querySelectorAll(".d30 .d-content .d-note")]
      .find(node => node.textContent === before);
    if (notice) notice.textContent = after;
  }

  if (n === 37 && (j === 2 || j === 3)) {
    replaceNotice(
      "Nakon potvrde procjena je vidljiva studentu i ostaje uz ovu snimku.",
      "Nakon potvrde procjena ostaje privatna i sprema se uz ovu snimku."
    );
  }
  if (n === 38 && j === 1) {
    replaceNotice(
      "Druga strana vidi tvoj odgovor tek nakon obje potvrde.",
      "Potvrdom spremaš privatno tumačenje. Slanje je zaključano."
    );
  }
  if (n === 38 && j === 2) {
    replaceNotice(
      "Tvoj odgovor ostaje zatvoren drugoj strani do njezine potvrde.",
      "Odgovor je privatan. Rad je predan pa slanje nije dostupno."
    );
  }
  if (n === 41 && j === 1) {
    const card = document.querySelector('.d30 [data-do="mn-advice-create"]')?.closest("aside");
    if (!card?.parentElement.matches(".d-split")) return;
    // Keep the focused editor and its selection while adding the notice below the card.
    const stack = document.createElement("div");
    stack.className = "d-stack";
    card.before(stack);
    stack.moveBefore(card, null);
    for (const field of card.querySelectorAll("textarea")) field.style.isolation = "isolate";
    const notice = document.createElement("div");
    notice.className = "d-note";
    notice.setAttribute("role", "status");
    notice.textContent = "Student će ih vidjeti tek kad ih preneseš u komentar i potvrdiš slanje.";
    stack.append(notice);
  }
  if (n === 41 && j === 2) {
    replaceNotice(
      "Student bira smjer i obrazlaže izbor.",
      "Prijedlozi su privatni. Komentar je u izborniku."
    );
    const toast = document.querySelector(".d30 .d-toast");
    if (toast?.textContent === "Student može usporediti oba prijedloga.") {
      toast.textContent = "Prijedlozi su spremljeni privatno. Prije slanja potvrdi komentar.";
    }
  }
}
