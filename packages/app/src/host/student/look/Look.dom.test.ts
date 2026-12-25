// @vitest-environment jsdom
import { createElement as h } from "react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
import { clean, field, key, mountNode, press, type } from "../home/task-desk.test-support";
import { Fact, Find, LookPage } from "./Look";

afterEach(clean);

it("draws the title, the quiet line, the way back and the actions, and nothing for what a page does not have", async () => {
  const { host, again } = await mountNode(h(LookPage, { title: "Naslov", sub: "Podnaslov", back: { href: "/natrag", label: "Moji kolegiji" }, actions: h("button", null, "Radnja"), width: "narrow" }, h("p", null, "Tijelo")));
  expect(host.querySelector("h1")!.textContent).toBe("Naslov");
  expect(host.querySelector("h1")!.nextElementSibling!.textContent).toBe("Podnaslov");
  expect(host.querySelector('a[href="/natrag"]')!.textContent).toBe("Moji kolegiji");
  expect(host.querySelector("header button")).not.toBeNull();
  expect((host.firstElementChild as HTMLElement).dataset.width).toBe("narrow");
  await again(h(LookPage, { title: "Naslov", sub: null }));
  expect(host.textContent).toBe("Naslov");
  expect(host.querySelector("a, header p")).toBeNull();
  expect((host.firstElementChild as HTMLElement).dataset.width).toBe("wide");
});

it("the search field empties with Escape and the cross, and leaves Escape alone when it is empty", async () => {
  const onChange = vi.fn();
  const { host, again } = await mountNode(h(Find, { value: "", onChange, label: "Traži radove" }));
  expect(field(host).getAttribute("aria-label")).toBe("Traži radove");
  expect(host.querySelector("button")).toBeNull();
  expect(await key(field(host), "Escape")).toBe(false);
  await type(field(host), "esej");
  expect(onChange).toHaveBeenLastCalledWith("esej");
  await again(h(Find, { value: "esej", onChange, label: "Traži radove" }));
  expect(await key(field(host), "Escape", { isComposing: true })).toBe(false);
  expect(await key(field(host), "Escape")).toBe(true);
  expect(onChange).toHaveBeenLastCalledWith("");
  await press(host.querySelector('button[aria-label="Očisti pretragu"]')!);
  expect(document.activeElement).toBe(field(host));
  expect(onChange).toHaveBeenCalledTimes(3);
});

it("a fact is a name and its value in a list of definitions", async () => {
  const { host } = await mountNode(h("dl", null, h(Fact, { name: "Rok", children: "danas" })));
  expect(host.innerHTML).toBe("<dl><dt>Rok</dt><dd>danas</dd></dl>");
});
