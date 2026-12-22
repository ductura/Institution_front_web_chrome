import { expect, test } from "@playwright/test";
import { cssTies } from "./scan";

const ties = async (page: import("@playwright/test").Page, css: string, html = '<p class="aaa111_a bbb222_b">x</p>') => {
  await page.setContent(`<style>${css}</style>${html}`);
  return page.evaluate(cssTies);
};

test("a tie names the property, the winner and the loser", async ({ page }) => {
  expect(await ties(page, ".aaa111_a{gap:1px}.bbb222_b{gap:2px}")).toEqual([
    { property: "row-gap", wins: ".b", loses: ".a" }, { property: "column-gap", wins: ".b", loses: ".a" }]);
});
test("a doubled class, one module, equal values and an unused rule are no tie", async ({ page }) => {
  expect(await ties(page, ".aaa111_a.aaa111_a{color:red}.bbb222_b{color:blue}")).toEqual([]);
  expect(await ties(page, ".aaa111_a{color:red}.aaa111_b{color:blue}", '<p class="aaa111_a aaa111_b">x</p>')).toEqual([]);
  expect(await ties(page, ".aaa111_a{color:red}.bbb222_b{color:red}")).toEqual([]);
  expect(await ties(page, ".aaa111_a{color:red}.ccc333_c{color:blue}")).toEqual([]);
  expect(await ties(page, ".aaa111_a{color:red}.aaa111_a{color:blue}.bbb222_b{color:blue}")).toEqual([]);
});
test("a logical and a physical side are one property", async ({ page }) => {
  expect(await ties(page, ".aaa111_a{padding-block:1px}.bbb222_b{padding-top:2px}")).toEqual([{ property: "padding-top", wins: ".b", loses: ".a" }]);
  expect(await ties(page, ".aaa111_a{padding-top:1px}.bbb222_b{padding-top:2px}p.ccc333_c{padding-block:3px}", '<p class="aaa111_a bbb222_b ccc333_c">x</p>')).toEqual([]);
  expect(await ties(page, ".aaa111_a{inline-size:1px}.bbb222_b{width:1px}")).toEqual([]);
});
test("hover, media, pseudo-elements and :is/:where weigh as in the browser", async ({ page }) => {
  expect(await ties(page, ".aaa111_a:hover{color:red}.bbb222_b:focus-visible{color:blue}")).toHaveLength(1);
  expect(await ties(page, "@media(min-width:1px){.aaa111_a{color:red}}@media(max-width:1px){.bbb222_b{color:blue}}.bbb222_b{color:green}")).toHaveLength(1);
  expect(await ties(page, ".aaa111_a::before{color:red;content:''}.bbb222_b{color:blue}")).toEqual([]);
  expect(await ties(page, ".aaa111_a:where(.x){color:red}.bbb222_b{color:blue}", '<p class="aaa111_a bbb222_b x">x</p>')).toHaveLength(1);
  expect(await ties(page, ".aaa111_a:is(p,.x){color:red}.bbb222_b{color:blue}")).toEqual([]);
  expect(await ties(page, ".aaa111_a{color:red!important}.bbb222_b{color:blue}")).toEqual([]);
});
