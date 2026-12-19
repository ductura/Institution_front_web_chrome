// @vitest-environment jsdom
// PORUKE-WEB: a new message is a line of its own kind in the bell. The server cannot mute that kind as a whole
// (a conversation is muted on its own), so its line offers no "stop showing"; the head links to the conversations.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { NotificationBell } from "./index";
import { labels } from "./notification-labels.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

const message = { id: "m", text: "Nova poruka u razgovoru", when: "14. 12. 2026.", read: false, href: "/poruke/c1", kind: "message" as const };
const comment = { id: "c", text: "Novi komentar na radu", when: "14. 12. 2026.", read: false, href: "/student/radni-prostor/a", kind: "comment" as const };

function mount(props: { unmutable?: readonly ("message" | "comment")[]; place?: { href: string; label: string } } = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<NotificationBell entries={[message, comment]} unread={2} status="ready" labels={labels} onOpenEntry={() => {}} defaultOpen {...props} />));
}

const named = (name: string) => [...document.querySelectorAll("button, a")].filter((el) => el.getAttribute("aria-label") === name);

describe("a new message in the bell", () => {
  it("is a link to its conversation under the kind 'Poruke'", () => {
    mount({ unmutable: ["message"] });
    const link = [...document.querySelectorAll("a")].find((a) => a.textContent?.includes("Nova poruka u razgovoru"));
    expect(link?.getAttribute("href")).toBe("/poruke/c1");
    expect([...document.querySelectorAll('[aria-label="Vrsta obavijesti"] button')].map((b) => b.textContent)).toContain(`${labels.kinds.message}1`);
  });
  it("an unmutable kind offers no 'stop showing'; another kind still does", () => {
    mount({ unmutable: ["message"] });
    expect(named(labels.more("Nova poruka u razgovoru"))).toHaveLength(0);
    expect(named(labels.more("Novi komentar na radu"))).toHaveLength(1);
  });
  it("without the list the kind stays mutable as before", () => {
    mount();
    expect(named(labels.more("Nova poruka u razgovoru"))).toHaveLength(labels.muteKind.message === undefined ? 0 : 1);
  });
  it("the head links to the conversations when the host gives a place", () => {
    mount({ place: { href: "/aplikacija/poruke", label: "Poruke" } });
    const place = named("Poruke").find((el) => el.tagName === "A");
    expect(place?.getAttribute("href")).toBe("/aplikacija/poruke");
    expect(place?.getAttribute("title")).toBe("Poruke");
  });
});
