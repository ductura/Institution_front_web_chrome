// @vitest-environment jsdom
// IDN-16: a language changed on a step keeps the frame and what the step holds. A file of its own, so the English
// words are not loaded yet. Invented data only.
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { useLocale } from "../../../../i18n";
import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../../i18n/interface-locale";
import { stepsText } from "./messages.hr";
import StepsShell, { type StepsShellProps } from "./StepsShell";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;
const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((done) => setTimeout(done, 0)); });

function ToEnglish() {
  const { setLocale } = useLocale();
  return createElement("button", { type: "button", onClick: () => void setLocale("en") }, "to-en");
}

describe("a language change on the frame of the submission", () => {
  it("shows the path, the back link and the panel in English", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const props: StepsShellProps = {
      step: "beforeSubmit", workHref: "/rad", receiptHref: "/potvrda", onRetry: () => {}, label: stepsText.beforeSubmitTitle,
      work: { kind: "ready", course: "Ogledni kolegij", title: "Ogledni rad", workState: "submitted" },
      requestedAt: "5. 11. 2026. u 21:14", children: null,
    };
    act(() => root.render(createElement(LocaleProvider, { call, children: createElement(Fragment, null,
      createElement(ToEnglish), createElement(StepsShell, props),
    ) })));
    await flush();
    expect(host.textContent).toContain(stepsText.frame.backToWork);

    await act(async () => { host.querySelector("button")!.click(); });
    await flush();
    await act(async () => { await vi.dynamicImportSettled(); });
    await flush();

    const text = host.textContent!;
    expect(text).toContain("Back to the work");
    expect(text).toContain("Submission of this work was already requested on 5. 11. 2026. at 21:14.");
    expect(text).toContain("Open the submission receipt");
    expect([...host.querySelectorAll("ol li")].map((li) => li.textContent)).toEqual(
      ["1 Text", "2 Declaration", "3 Before submitting", "4 Submission", "5 Receipt"],
    );
    expect(text).not.toContain(stepsText.frame.backToWork);
    act(() => root.unmount());
    host.remove();
  });
});
