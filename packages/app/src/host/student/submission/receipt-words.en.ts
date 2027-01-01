// IDN-16: the English chunk of the receipt and the revision, loaded only for an English interface.
import { formatDateTime } from "@ductura/ui";

import { zagrebEpochMs, zagrebOffset } from "../../../../../../src/lib/i18n/zagreb.ts";
import { receiptTextEn } from "./receipt/messages.en";
import { revisionTextEn } from "./revision/messages.en";
import type { ReceiptWords } from "./receipt-words";

const at = (iso: string) => formatDateTime(iso, "en", { timeZone: "Europe/Zagreb" });

export const receiptWordsEn: ReceiptWords = {
  locale: "en",
  receipt: receiptTextEn,
  revision: revisionTextEn,
  at,
  zoned: (iso) => (zagrebEpochMs(iso) === null ? iso : `${at(iso)} (UTC+${zagrebOffset(iso) === "+01:00" ? 1 : 2})`),
  utcAt: (iso) => (Number.isNaN(Date.parse(iso)) ? null : formatDateTime(iso, "en", { timeZone: "UTC" })),
  count: (n) => n.toLocaleString("en-GB"),
};
