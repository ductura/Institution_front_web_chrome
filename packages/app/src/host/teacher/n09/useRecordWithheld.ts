import { useEffect, useState } from "react";

import { recordWithheld } from "../review/event-log/read";

/**
 * Whether a record that was not found is only held back until the assignment shows its students' names (ARH-S8c);
 * the server answers both alike. Null while that is being asked.
 */
export function useRecordWithheld(documentId: string, notFound: boolean): boolean | null {
  const [withheld, setWithheld] = useState<boolean | null>(null);
  useEffect(() => {
    setWithheld(null);
    if (!notFound) return;
    let active = true;
    void recordWithheld(documentId).then((answer) => { if (active) setWithheld(answer); });
    return () => { active = false; };
  }, [documentId, notFound]);
  return withheld;
}
