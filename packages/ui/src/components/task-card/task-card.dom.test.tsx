// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { TaskCard, TaskCardLink, TaskCardList, TaskGroupHead, timeLeftOf } from "./TaskCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

function mount(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

const DAY = 24 * 60 * 60 * 1000;
const labels = { days: (n: number) => `Još ${n} d`, hours: (h: number, m: number) => `Još ${h} h ${m} min` };

describe("timeLeftOf", () => {
  const now = Date.parse("2026-12-08T10:00:00.000Z");
  it("counts days, then hours in the last day, and is near under two days", () => {
    expect(timeLeftOf(new Date(now + 3 * DAY).toISOString(), now, labels)).toEqual({ share: 3 / 14, text: "Još 3 d", near: false });
    expect(timeLeftOf(new Date(now + 90 * 60000).toISOString(), now, labels)).toMatchObject({ text: "Još 1 h 30 min", near: true });
    expect(timeLeftOf(new Date(now + 30 * DAY).toISOString(), now, labels)?.share).toBe(1);
  });
  it("is null once passed or unreadable", () => {
    expect(timeLeftOf(new Date(now - 1).toISOString(), now, labels)).toBeNull();
    expect(timeLeftOf("nije datum", now, labels)).toBeNull();
  });
});

describe("TaskCard (Daniel 8. 12.)", () => {
  it("is a group head and a list of cards with the leaf, the title, the line and one link", () => {
    mount(
      <>
        <TaskGroupHead id="k1" slot={2} name="Izmišljeni kolegij" count={1} />
        <TaskCardList label="Zadaci">
          <TaskCard as="li" slot={2} leaf={{ day: "15", month: "pro", tone: "near" }} title="Izmišljeni esej" meta="Rok 15. 12." metaId="m1"
            action={<TaskCardLink href="/brz-put" aria-label="Brz put: Izmišljeni esej">Brz put</TaskCardLink>} />
        </TaskCardList>
      </>,
    );
    const head = document.querySelector("h2#k1")!;
    expect(head.textContent).toBe("Izmišljeni kolegij1");
    // The dot comes first and is empty; the count is the last hidden mark.
    const marks = head.querySelectorAll("[aria-hidden=true]");
    expect(marks[marks.length - 1]?.textContent).toBe("1");
    const list = document.querySelector("ul")!;
    expect(list.getAttribute("role")).toBe("list");
    const card = list.querySelector("li")!;
    expect(card.dataset.slot).toBe("2");
    expect(card.dataset.u).toBe("near");
    expect(card.querySelector("[aria-hidden=true]")?.textContent).toBe("15pro");
    expect(card.querySelector("#m1")?.textContent).toBe("Rok 15. 12.");
    expect(card.querySelector("a")?.getAttribute("href")).toBe("/brz-put");
    // Without details there is no chevron.
    expect(card.querySelector("button")).toBeNull();
  });

  it("shows the foot under the card, always and without a chevron", () => {
    mount(<TaskCard as="div" title="Sesija" foot={<p>Dopuna</p>} />);
    expect(document.querySelector("button")).toBeNull();
    expect(document.querySelector("p")?.textContent).toBe("Dopuna");
  });

  it("opens the details in place behind a named chevron", () => {
    mount(<TaskCard title="Esej" details={<p>Pojedinosti</p>} detailsLabel="Pojedinosti zadatka: Esej" detailsId="d1" />);
    const more = document.querySelector("button")!;
    expect(more.getAttribute("aria-label")).toBe("Pojedinosti zadatka: Esej");
    expect(more.getAttribute("aria-controls")).toBe("d1");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById("d1")).toBeNull();
    act(() => more.click());
    expect(more.getAttribute("aria-expanded")).toBe("true");
    const region = document.getElementById("d1")!;
    expect(region.getAttribute("role")).toBe("region");
    expect(region.textContent).toBe("Pojedinosti");
    act(() => document.querySelector("label")!.click());
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById("d1")).toBeNull();
  });

  it("sets the bar through the CSSOM and keeps it from the reader", () => {
    mount(<TaskCard title="Esej" time={{ share: 0.5, text: "Još 7 d", near: false }} />);
    const fill = document.querySelector("[aria-hidden=true] span span") as HTMLElement;
    expect(fill.style.getPropertyValue("--left")).toBe("0.5");
    expect(document.body.textContent).toContain("Još 7 d");
  });

  it("keeps the mounted bar in sync when the remaining time or its label changes", () => {
    const card = (share: number, text: string, near: boolean) => <TaskCard title="Esej" time={{ share, text, near }} />;
    mount(card(0.5, "Još 7 d", false));
    const fill = host!.querySelector<HTMLElement>("[aria-hidden=true] span span")!;
    act(() => root!.render(card(0.1, "Još 2 d", true)));
    expect(fill.style.getPropertyValue("--left")).toBe("0.1");
    expect(fill.closest("[data-near]")).not.toBeNull();
    act(() => root!.render(card(0.1, "Još 2 dana", false)));
    expect(host!.textContent).toContain("Još 2 dana");
    expect(fill.closest("[data-near]")).toBeNull();
  });

  it("titles the card with a plain span, or with the heading a page asks for (DIZ-KARTICE-KOLEGIJI)", () => {
    mount(
      <>
        <TaskCard title="Bez naslova" />
        <TaskCard title="Izmišljeni kolegij" heading={{ level: 3, id: "kolegij-k1" }} />
      </>,
    );
    expect(document.querySelectorAll("h2, h3")).toHaveLength(1);
    const title = document.querySelector("h3")!;
    expect(title.id).toBe("kolegij-k1");
    expect(title.textContent).toBe("Izmišljeni kolegij");
  });

  it("carries a page's data attributes, never over its own slot (DIZ-KARTICE-RADOVI)", () => {
    mount(<TaskCard as="li" slot={2} title="Izmišljeni rad" marks={{ "data-row-kind": "open", "data-id": "r1", "data-slot": "5" }} />);
    const card = document.querySelector("li")!;
    expect(card.getAttribute("data-row-kind")).toBe("open");
    expect(card.getAttribute("data-id")).toBe("r1");
    expect(card.getAttribute("data-slot")).toBe("2");
  });
});
