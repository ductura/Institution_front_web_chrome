// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import MyRightsPage from "./MyRightsPage";

function page() {
  const host = document.createElement("main");
  host.innerHTML = renderToStaticMarkup(<MyRightsPage />);
  return host;
}

it("separates an account request from restoring a personal draft and requesting removal of a submission", () => {
  const host = page();
  const topics = [...host.querySelectorAll('[aria-labelledby="prava-ispravak"] h3')];
  expect(topics.map(h => h.textContent)).toEqual(["Zahtjev za brisanje računa", "Koš za nacrte", "Predani radovi"]);
  const [account, draft, submission] = topics.map(h => h.nextElementSibling?.textContent);
  expect(account).toContain("Referadi");
  expect(account).toContain("Sam zahtjev ne briše račun ni radove");
  expect(draft).toContain("„Moji radovi”");
  expect(draft).toContain("Za vraćanje imate 30 dana od premještanja");
  expect(submission).toContain("„Zatraži brisanje”");
  expect(submission).toContain("odobriti ili odbiti");
  expect(submission).toContain("Odobrenje ne znači da je rad već izbrisan");
  expect(submission).toContain("timske radove");
  expect(host.querySelector("form, button")).toBeNull();
});

it("keeps the retention limits and pending legal review visible without assigning a universal expiry", () => {
  const host = page();
  const retention = host.querySelector('[aria-labelledby="prava-trajanje"]')!.textContent;
  expect(retention).toContain("zakonska obveza čuvanja ili pravno zadržavanje");
  expect(retention).not.toMatch(/\d/u);
  expect(host.querySelector("footer")?.textContent).toContain("Ova uputa čeka pravni pregled.");
});
