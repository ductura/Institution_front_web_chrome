// IDN-16: the English words of the second factor at sign-in and before a sensitive action.
import type { SecondFactorWords } from "./words";

export const secondFactorMessagesEn: SecondFactorWords["auth"] = {
  checking: "Checking two-step verification…",
  gate: {
    title: "Two-step verification",
    lead: "You are signed in through AAI@EduHr. To continue, enter the code from your authenticator app.",
    enrolLead: "Your account requires two-step verification. Turn it on once, then continue to your page.",
    lockedTitle: "Two-step verification is temporarily locked",
    locked: "There were too many failed attempts. Try again in a few minutes or contact your institution's administrator.",
    checkAgain: "Check again",
    unavailable: "The state of two-step verification cannot be read right now.",
  },
  code: {
    totpLabel: "Code from the app",
    totpHint: "The six digits the app shows right now.",
    recoveryLabel: "Recovery code",
    recoveryHint: "One of the recovery codes you got when you turned it on, e.g. ABCD-EFGH-IJKL-MNOP. Each works once.",
    submit: "Check code",
    checking: "Checking…",
    useRecovery: "I don't have the app with me: use a recovery code",
    useTotp: "Use the code from the app",
    totpFormat: "Enter the six digits from the app.",
    recoveryFormat: "A recovery code has 16 letters and digits in four groups, e.g. ABCD-EFGH-IJKL-MNOP.",
  },
  failure: {
    refused: "The code was not accepted. Check it and enter it again.",
    tooMany: "Too many attempts. Wait a few minutes, then try again.",
    invalid: "The code is not in the expected form.",
    signedOut: "Your session has expired. Sign in again.",
    forbidden: "Two-step verification is not available for this account.",
    unavailable: "The server is not responding right now. Try again.",
  },
  stepUp: {
    title: "Confirm it's you",
    lead: "This action needs a fresh two-step verification code.",
    cancel: "Cancel",
  },
};
