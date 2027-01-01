// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { CitationSettingsDialog } from "./CitationSettingsDialog";
import { WorkPartsDialog } from "./WorkPartsDialog";
import { workPartsMessages as t } from "./messages.hr";
import { overwritesWorkPart } from "./work-parts-document";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

const actions = { onApply: () => true, onClose() {} };

it("shows the declaration template and keeps disabled text fields out of the dialog", () => {
  const html = renderToStaticMarkup(<WorkPartsDialog {...actions} declarationTemplate="Tekst za ogledni rad."
    value={{
      declaration: { enabled: true, text: "" },
      dedication: { enabled: true, text: "Mojoj obitelji." },
      acknowledgments: { enabled: false, text: "Skrivena zahvala" },
      biography: { enabled: true, text: "Ogledni životopis" },
      abbreviations: true, romanNumerals: false, endnotes: true, index: false,
    }} />);
  expect(html).toContain("Uključite samo dijelove koje Vaš fakultet traži ili dopušta.");
  for (const hint of Object.values(t.hints)) expect(html).toContain(hint);
  expect(html).toContain('placeholder="Tekst za ogledni rad."');
  expect(html).toContain("Tekst posvete");
  expect(html).toContain("Mojoj obitelji.");
  expect(html).toContain("Ogledni životopis");
  expect(html).toContain('placeholder="Kratak životopis u trećem licu"');
  expect(html).not.toContain("Skrivena zahvala");
  expect(html).not.toContain("Tekst zahvale");
  expect(html.match(/<input[^>]*\bchecked=""/g)).toHaveLength(5);
});

it("keeps existing section text until removal is explicitly confirmed", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const apply = vi.fn(() => true);
  const close = vi.fn();
  const value = {
    declaration: { enabled: false, text: "" },
    dedication: { enabled: false, text: "" },
    acknowledgments: { enabled: true, text: "Ogledni odjeljak." },
    biography: { enabled: false, text: "" },
    abbreviations: false, romanNumerals: false, endnotes: false, index: false,
  };
  const action = (label: string) => [...host.querySelectorAll("button")].find((item) => item.textContent === label)!;
  try {
    await act(async () => root.render(<WorkPartsDialog value={value}
      requiresConfirmation={(draft) => overwritesWorkPart(value, draft)} onApply={apply} onClose={close} />));
    const acknowledgment = [...host.querySelectorAll("label")]
      .find((label) => label.textContent?.trim() === t.acknowledgments)?.querySelector("input")!;
    await act(async () => acknowledgment.click());
    await act(async () => action(t.done).click());
    expect(apply).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.overwriteWarning);
    await act(async () => action(t.confirmOverwrite).click());
    expect(apply).toHaveBeenCalledWith({ ...value, acknowledgments: { ...value.acknowledgments, enabled: false } });
    expect(close).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("uses the available institution styles when there are no profiles", () => {
  const html = renderToStaticMarkup(<CitationSettingsDialog {...actions}
    value={{ styleId: "demo-style", profileId: "" }}
    styles={[{ value: "demo-style", label: "Ogledni stil" }]} profiles={[]} />);
  expect(html).toContain('value="demo-style" selected=""');
  expect(html).not.toContain("Odaberite profil");
});

it("disables applying when the settings are unavailable", () => {
  const html = renderToStaticMarkup(<CitationSettingsDialog {...actions}
    value={{ styleId: "", profileId: "" }} styles={[]} profiles={[]} />);
  expect(html).toContain("Postavke citiranja trenutačno nisu dostupne.");
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Gotovo<\/button>/);
});
