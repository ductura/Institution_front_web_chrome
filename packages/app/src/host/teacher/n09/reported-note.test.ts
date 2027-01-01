import { expect, it } from "vitest";
import { isInterruption } from "@/client/replay-marks";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { stepsNotReceivedMeta, stepsNotReceivedNote } from "../../../../../../src/components/summary/steps-not-received";
import { reportedNote } from "./reported-note";

const offline = { cause: "offline", statedBy: "client" } as const;
const unclean = { cause: "unclean_close", statedBy: "client" } as const;

it("R-143: a break carries the cause the browser stated, and only then", () => {
  expect(reportedNote()).toBe(messagesHr.replay.stepsNotReceivedNote);
  expect(reportedNote(offline)).toContain("bez veze s mrežom");
  expect(reportedNote(unclean)).toContain("nije bio uredno zatvoren");
  expect(stepsNotReceivedNote()).toMatch(/Uzrok nepoznat\.$/);
  expect(stepsNotReceivedNote(offline)).not.toMatch(/nepoznat/);
  expect(stepsNotReceivedMeta(unclean)).toContain(stepsNotReceivedNote(unclean));
});

it("R-143: a cause outside the contract is not a cause", () => {
  expect(isInterruption({ cause: "shared_device", statedBy: "client" })).toBe(false);
  expect(isInterruption({ cause: "offline", statedBy: "server" })).toBe(false);
});
