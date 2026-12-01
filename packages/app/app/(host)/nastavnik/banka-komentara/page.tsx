import { Suspense } from "react";

import BankPageRoot from "../../../../src/host/teacher/comment-bank-page/BankPageRoot";

/** "Banka komentara" (FUN-BANKA-WEB-STRANICA): the teacher's own bank, without opening a work. */
export default function Page() {
  return <Suspense><BankPageRoot /></Suspense>;
}
