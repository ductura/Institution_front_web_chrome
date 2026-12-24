// @vitest-environment jsdom
import { expect, it } from "vitest";
import type { ReaderData } from "../reader-model";
import { reviewPage, workPage } from "./files";

const bad = '<img src=x onerror="alert(1)">';
const data: ReaderData = {
  title: bad, workType: "Seminarski rad", student: bad, teacher: null, institution: null, receiptId: null, revision: 3,
  railLabel: "", railTitle: "", versions: [{ revision: 3, at: "2026-12-11T13:32:00Z", text: new Map() }], chapters: [], comments: [],
};
const read = (html: string) => new DOMParser().parseFromString(html, "text/html");

it("keeps the author's structure and drops everything that belongs to the screen", () => {
  const whole = document.createElement("div");
  whole.innerHTML = `<header>naslovnica</header><section><h2>1. Uvod</h2><p data-p="a" class="x" onclick="alert(1)">Tekst <strong>rada</strong></p>
    <p data-p="b" data-marker="2.">Druga stavka</p><p data-p="c" data-quote="">Navod</p>
    <div data-p="d"><table><tbody><tr><td colspan="2" style="color:red">Sjever</td></tr></tbody></table><img src="blob:x" alt="Vrt"><script>alert(1)</script></div></section>`;
  const page = read(workPage(data, whole)), section = page.querySelector("section")!;
  expect(section.innerHTML.replace(/\s+/g, " ")).toBe('<h2>1. Uvod</h2><p>Tekst <strong>rada</strong></p> <p>2. Druga stavka</p><blockquote>Navod</blockquote> <div><table><tbody><tr><td colspan="2">Sjever</td></tr></tbody></table>[Slika: Vrt]</div>');
  expect(page.querySelector("h1")!.textContent).toBe(bad);
  expect(page.querySelector("img, script")).toBeNull();
  // The drawing it was made from is not touched.
  expect(whole.querySelector("[data-quote]")).not.toBeNull();
});

it("writes the review as text", () => {
  const page = read(reviewPage(data, "Prvi red\n" + bad, [{ chapter: "Uvod", quote: bad, text: "Pojasni." }]));
  expect(page.querySelector("img")).toBeNull();
  expect(page.body.textContent).toContain("Pojasni.");
  expect(page.querySelectorAll("hr + p br")).toHaveLength(1);
});
