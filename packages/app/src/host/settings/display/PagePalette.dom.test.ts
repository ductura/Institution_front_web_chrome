// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, beforeAll } from "vitest";
import { AppearanceProvider, AppearanceButton } from "./Appearance";
import { defaultPalette, parsePalette } from "./PagePalette";
import { StudentBackground } from "./StudentBackground";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  const proto = HTMLDialogElement.prototype;
  const { showModal, close } = proto;
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  return () => { Object.assign(proto, { showModal, close }); };
});

it("accepts known tones, hex accents and bounded integer surface tints", () => {
  expect(parsePalette({id:"#01acb0",tint:5})).toEqual({id:"#01acb0",tint:5});
  expect(parsePalette({id:"tone-11-29",tint:20}).id).toBe("tone-11-29");
  expect(parsePalette({id:"tone-12-30",tint:20})).toEqual(defaultPalette);
  expect(parsePalette(null)).toEqual(defaultPalette);
  expect(parsePalette({ id: "red", tint: 80 })).toEqual(defaultPalette);
  expect(parsePalette({ id: "blue", tint: 101 })).toEqual({ id: "blue", tint: 0 });
  expect(parsePalette({ id: "blue", tint: 60 })).toEqual({ id: "blue", tint: 60 });
});

async function withPalette(run: (
  render: (owner: string) => void, click: (query: string) => void, html: HTMLElement, host: HTMLElement,
) => Promise<void>) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const html = document.documentElement;
  const previous = html.dataset.theme;
  const render = (owner: string) => act(() => root.render(h(AppearanceProvider, {
    children: h("div", {}, h(AppearanceButton, {}), h(StudentBackground, { owner })),
  })));
  const click = (query: string) => act(() => host.querySelector<HTMLButtonElement>(query)!.click());
  try {
    await run(render, click, html, host);
  } finally {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
    if (previous) html.dataset.theme = previous;
    else delete html.dataset.theme;
  }
  expect(html.style.getPropertyValue("--page-accent")).toBe("");
}

it("keeps palette choices separate for each owner in the same shell", async () => {
  await withPalette(async (render, click, html) => {
    render("student.one");
    click(".appearanceButton");
    await act(async () => click(".themes button:first-child"));
    click(".tones button:nth-child(4)");
    expect(html.dataset.pagePalette).toBe("green");
    for (const owner of ["teacher.one", "admin.one", "operator.one"]) {
      render(owner);
      expect(html.dataset.pagePalette).toBeUndefined();
      click(".tones button:nth-child(2)");
      expect(html.dataset.pagePalette).toBe("silver");
    }
    render("student.one");
    expect(html.dataset.pagePalette).toBe("green");
  });
});

it("keeps the active palette with its theme and clears it on reset or exit", async () => {
  await withPalette(async (render, click, html, host) => {
    render("student.one");
    click(".appearanceButton");
    expect(host.querySelectorAll(".tones button")).toHaveLength(30);
    click(".tones button:nth-child(3)");
    expect(html.dataset.pagePalette).toBe("blue");
    await act(async () => click(".themes button:first-child"));
    expect(html.dataset.pagePalette).toBeUndefined();
    click(".tones button:nth-child(4)");
    expect(html.dataset.pagePalette).toBe("green");
    await act(async () => click(".themes button:nth-child(2)"));
    expect(html.dataset.pagePalette).toBe("blue");
    click(".restorePalette");
    expect(html.dataset.pagePalette).toBeUndefined();
    click(".tones button:nth-child(5)");
    click(".reset");
    expect(html.dataset.pagePalette).toBe("purple");
    click(".confirmReset");
    expect(html.dataset.pagePalette).toBeUndefined();
  });
});

it("can keep a category, save a named copy and opt out of reset prompts", () => {
  const host=document.createElement("div");
  document.body.append(host);
  const root=createRoot(host);
  const click=(q:string)=>act(()=>host.querySelector<HTMLElement>(q)!.click());
  const html=document.documentElement;
  try {
    act(()=>root.render(h(AppearanceProvider,{children:h("div",{},h(AppearanceButton,{}),h(StudentBackground,{owner:"copy"}))})));
    click(".appearanceButton");
    click(".tones button:nth-child(3)");
    click(".pageZoom .extraRow button:nth-child(4)");
    click(".reset");
    click(".resetWindow .savedInner > label input");
    const input=host.querySelector<HTMLInputElement>(".resetWindow input[type=text]")!;
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"Proba");
      input.dispatchEvent(new Event("input",{bubbles:true}));
    });
    click(".keepHeading button");
    expect(host.querySelectorAll(".keepOptions input:checked")).toHaveLength(12);
    click(".keepHeading button");
    expect(host.querySelectorAll(".keepOptions input:checked")).toHaveLength(0);
    click(".keepOptions label:nth-child(6) input");
    click(".resetWindow .savedInner > label:last-of-type input");
    click(".confirmReset");
    const saved=JSON.parse(localStorage.getItem("ductura.student.background.v1.copy")!);
    expect(saved.items[1]).toMatchObject({name:"Proba",palette:{id:"blue"},snapshot:{zoom:125}});
    expect(html.dataset.pagePalette).toBe("blue");
    expect(host.querySelector(".pageZoom output")!.textContent).toBe("100%");
    click(".reset");
    expect(host.querySelector(".resetWindow")).toBeNull();
    expect(html.dataset.pagePalette).toBeUndefined();
    click(".askReset input");
    click(".tones button:nth-child(3)");
    click(".reset");
    expect(host.querySelector(".resetWindow")).not.toBeNull();
  } finally {
    act(()=>root.unmount());
    host.remove();
    localStorage.clear();
  }
});
