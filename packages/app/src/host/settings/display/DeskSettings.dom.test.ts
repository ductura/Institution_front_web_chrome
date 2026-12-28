import { expect, it } from "vitest";
import { deskSettings } from "./DeskSettings";
import { readGlass } from "./WindowGlass";

it("keeps complete task orders and valid atlas coordinates", () => {
  const order = ["tasks","header","timeline"];
  expect(deskSettings(JSON.stringify({ order, icons:{find:0,create:4670,sort:4671}, side:"left" })))
    .toEqual({order, icons:{find:0,create:4670}, side:"left"});
  expect(deskSettings('{"order":["tasks","tasks","header"],"icons":{"find":-1}}')).toEqual(deskSettings(null));
});
it("restores notice style and both glass endpoints", () => {
  expect(readGlass({notice:"Istaknute",transparency:0}).notice).toBe("Istaknute");
  for (const transparency of [0,100]) expect(readGlass({transparency}).transparency).toBe(transparency);
  expect(readGlass(JSON.parse('{"notice":"bad"}')).notice).toBeUndefined();
});
