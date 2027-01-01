// IDN-16: the English words of switching the second factor on and of the recovery codes.
import type { SecondFactorWords } from "../auth/words";

export const accountSecondFactorMessagesEn: SecondFactorWords["account"] = {
  heading: "Two-step verification",
  intro: "Besides signing in through AAI@EduHr, Ductura also asks for a six-digit code from the authenticator app on your phone.",
  loading: "Reading the state of two-step verification…",
  unavailable: "The state of two-step verification cannot be read right now.",
  retry: "Try again",
  state: "State",
  on: "On",
  off: "Off",
  codesLeft: "Recovery codes left",
  fewCodes: "Only a few recovery codes are left. Make new ones while you still have access to the app.",
  locked: "There were too many failed attempts, so two-step verification is temporarily locked. Try again in a few minutes.",
  newCodes: "Make new recovery codes",
  newCodesBusy: "Making them…",
  newCodesNote: "New codes replace all the earlier ones; the old ones no longer work.",
  start: "Turn on two-step verification",
  startBusy: "Preparing…",
  steps: {
    app: "Open an authenticator app on your phone and add a new account.",
    scan: "Scan the QR code or type the key in by hand.",
    code: "Enter the code the app then shows.",
  },
  qrLabel: "QR code for the authenticator app",
  secretLabel: "Key for typing in by hand",
  codeLabel: "Code from the app",
  codeHint: "Six digits; the code changes every 30 seconds.",
  confirm: "Turn on",
  confirmBusy: "Turning on…",
  badUri: "The server did not send a valid QR code. Try again.",
  codes: {
    heading: "Recovery codes",
    lead: "Write them down or print them and keep them apart from your phone. Each code works once, and they are shown only now.",
    listLabel: "Recovery codes, ten in all",
    done: "I have saved the codes, continue",
  },
};
