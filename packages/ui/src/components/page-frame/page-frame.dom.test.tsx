// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { besideRetry } from "../calm";
import { PageState } from "../page-state";
import { PageFrame } from "./PageFrame";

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

describe("PageFrame (wave 1)", () => {
  it("has one h1, the lede, the way back before the title and the content after", () => {
    mount(<PageFrame title="Upitnici" lede="Ogledni opis." back={{ href: "/aplikacija/student/moji-zadaci", label: "Natrag na zadatke" }}><p>Sadržaj</p></PageFrame>);
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelector("h1")!.textContent).toBe("Upitnici");
    const back = document.querySelector("a")!;
    expect(back.getAttribute("href")).toBe("/aplikacija/student/moji-zadaci");
    // The arrow is decoration; the link's name is the text alone.
    expect(back.querySelector('[aria-hidden="true"]')!.textContent).toBe("← ");
    expect(back.compareDocumentPosition(document.querySelector("h1")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.body.textContent).toContain("Ogledni opis.");
    expect(document.body.textContent).toContain("Sadržaj");
  });

  it("renders no back link or lede when none is given", () => {
    mount(<PageFrame title="Moji radovi" />);
    expect(document.querySelector("a")).toBeNull();
    expect(document.querySelectorAll("p")).toHaveLength(0);
  });
});

describe("PageState (wave 1)", () => {
  it("loading is one status with the label read out", () => {
    mount(<PageState kind="loading" label="Učitavam…" lines={2} />);
    const status = document.querySelector('[role="status"]')!;
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.textContent).toBe("Učitavam…");
    expect(status.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
  });

  it("error is an alert with one retry button", () => {
    const retry = vi.fn();
    mount(<PageState kind="error" text="Nije se učitalo." retryLabel="Pokušaj ponovno" onRetry={retry} />);
    expect(document.querySelector('[role="alert"]')!.textContent).toBe("Nije se učitalo.");
    const buttons = document.querySelectorAll("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.textContent).toContain("Pokušaj ponovno");
    act(() => buttons[0]!.click());
    expect(retry).toHaveBeenCalledOnce();
  });

  it("error leaves the closing 'Pokušajte ponovno.' to its button, and changes no other sentence", () => {
    mount(<PageState kind="error" text="Nije dostupno. Pokušajte ponovno." retryLabel="Pokušaj ponovno" onRetry={() => undefined} />);
    expect(document.querySelector('[role="alert"]')!.textContent).toBe("Nije dostupno.");
    for (const text of ["Pokušajte ponovno.", "Nije dostupno. Pokušajte ponovno kasnije.", "Pokušajte ponovno. Ako se ponovi, javite se."]) expect(besideRetry(text)).toBe(text);
  });

  it("empty is a quiet line with an optional way on", () => {
    mount(<PageState kind="empty" text="Još nemaš nijedan rad." action={<a href="#upis">Upiši kolegij</a>} />);
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(document.querySelector("a")!.textContent).toBe("Upiši kolegij");
  });
});
