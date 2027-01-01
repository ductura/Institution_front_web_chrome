// @vitest-environment jsdom
// IDN-16: a language changed on the declaration keeps what the student opened and confirmed, with the old words
// until the English ones arrive. A file of its own, so they are not loaded yet. Invented data only.
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { useLocale } from "../../../../i18n";
import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../../i18n/interface-locale";
import DeclarationStep from "./DeclarationStep";
import { declarationStepText } from "./messages.hr";
import { createStepPorts } from "./step-ports";

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const mirror = vi.fn();
vi.mock("../../../../../../../src/components/predaja/Declaration.tsx", () => ({ useSessionTag: () => "tag-1", writeConfirmed: (...args: unknown[]) => mirror(...args) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const FORM = { formId: "test-izjava", formVersion: 1, formSha256: "a".repeat(64) };
const DRAFT = {
  baseVersion: 3, revision: 2, form: FORM, ownWork: { confirmed: false },
  humanHelp: { received: false, entries: [] },
  ai: { use: "not_used", declaredTools: [], attachments: [], externalAttachmentIds: [] },
  confirm: false,
};
const STATE = {
  state: "draft", submitted: false, currentRevision: 2, version: 4, formText: "Ogledni obrazac.",
  currentForm: { ...FORM, text: "Ogledni obrazac." }, draft: DRAFT as typeof DRAFT | null,
  payload: null as object | null, declarationSha256: null as string | null, uploads: [],
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const error = (status: number, code: string) => json(status, { error: code, code, messageKey: "errors.x", status, requestId: "00000000-0000-4000-8000-000000000000" });

/** A server holding one declaration; `answer` decides each PUT (default: accept on the current version). */
function server(start: typeof STATE & { declarationRequired?: boolean }, answer?: () => Promise<Response> | Response, conversations: readonly unknown[] = []) {
  let state = { ...start };
  const puts: unknown[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    // F4-PRE-R02: the assistant's list of conversations; none unless a test gives some.
    if (String(input).includes("/assistant-conversations")) return json(200, { assignmentId: ASSIGNMENT, conversations });
    if ((init?.method ?? "GET") === "GET") return json(200, state);
    const body = JSON.parse(String(init?.body)) as { confirm: boolean };
    puts.push(body);
    if (answer) return answer();
    state = { ...state, version: state.version + 1, state: body.confirm ? "confirmed" : "draft" };
    return json(200, state);
  };
  return { puts, hold: (next: typeof STATE) => { state = next; }, ports: createStepPorts(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl })) };
}

const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;
const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((done) => setTimeout(done, 0)); });

function ToEnglish() {
  const { setLocale } = useLocale();
  return createElement("button", { type: "button", onClick: () => void setLocale("en") }, "to-en");
}

describe("a language change on the declaration", () => {
  it("keeps the confirmation and the opened editing, now in English", async () => {
    const { ports } = server(STATE);
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(LocaleProvider, { call, children: createElement(Fragment, null,
      createElement(ToEnglish),
      createElement(DeclarationStep, { assignmentId: ASSIGNMENT, workState: "in_progress", ports, hrefOf: (p: string) => p, onSignIn: () => {} }),
    ) })));
    await flush();
    const box = () => host.querySelector<HTMLInputElement>("#sb-confirm")!;
    await act(async () => { box().click(); });
    await flush();
    await act(async () => { [...host.querySelectorAll("a")].find((a) => a.textContent === declarationStepText.editDeclaration)!.click(); });
    await flush();
    const held = box();
    expect(held.checked).toBe(true);
    const fields = () => host.querySelectorAll("textarea, input, select").length;
    const before = fields();

    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === "to-en")!.click(); });
    await flush();
    await act(async () => { await vi.dynamicImportSettled(); });
    await flush();

    expect(box()).toBe(held);
    expect(held.checked).toBe(true);
    expect(fields()).toBe(before);
    const text = host.textContent!;
    expect(text).toContain("Declaration on the use of generative artificial intelligence");
    expect(text).toContain("I confirm the declaration");
    expect(text).toContain("Close editing");
    expect(text).toContain("Your declaration declared");
    expect(text).toContain("The faculty’s text is official and is given in Croatian.");
    expect(text).toContain("Nobody helped me");
    // The statement form inside the page is another slice, so the page's own strings are compared.
    for (const key of ["title", "confirm", "confirmSaved", "recordedExplained", "closeEdit"] as const) {
      expect(text).not.toContain(declarationStepText[key]);
    }
    act(() => root.unmount());
    host.remove();
  });
});
