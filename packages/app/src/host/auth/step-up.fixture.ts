// A confirmed session whose server asks for a fresh code before an action (IDN-6), for the screens' tests.
import { act } from "react";

import { secondFactorMessages } from "./messages.hr";
import type { StepUpPort } from "./with-step-up";

export const FRESH_CODE_ASKED = { ok: false, status: 403, code: "forbidden", reason: "second_factor_required" } as const;

export const confirmedSession: StepUpPort = {
  read: async () => ({ kind: "ready", state: { required: false, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 8, locked: false } }),
};

const settle = async () => { for (let i = 0; i < 20; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
export const stepUpDialog = () => [...document.querySelectorAll("dialog")].find((d) => d.textContent?.includes(secondFactorMessages.stepUp.title));

/** Sends the code field as it stands; a test types the code into it first. */
export async function sendCode() {
  act(() => { stepUpDialog()!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
}

export async function giveUp() {
  act(() => { [...stepUpDialog()!.querySelectorAll("button")].find((b) => b.textContent === secondFactorMessages.stepUp.cancel)!.click(); });
  await settle();
}
