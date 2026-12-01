"use client";

import { commentBankPort } from "../comment-bank/port";
import BankPage from "./BankPage";

/** The route's "Banka komentara" over the real port (teacher.comment-bank.*); createApi is made per call, in the browser. */
export default function BankPageRoot() {
  return <BankPage port={commentBankPort} />;
}
