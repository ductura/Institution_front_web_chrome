import { Details } from "@ductura/ui";

import { recordLimitsMessages as t } from "./messages.hr";

/** The end of every view of a record: closed until asked for, so the view itself stays the first thing seen. */
export function RecordLimits({ open }: { /** Printed whole. */ open?: true }) {
  return (
    <Details summary={t.title} data-record-limits="" open={open}>
      {([[t.notSeen, t.notSeenItems], [t.notShown, t.notShownItems]] as const).map(([lead, items]) => (
        <div key={lead}><p><strong>{lead}:</strong></p><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></div>
      ))}
      <p>{t.person}</p>
    </Details>
  );
}
