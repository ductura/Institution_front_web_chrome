"use client";

import { useEffect, useState } from "react";
import { Button, Dialog, SearchField, Select } from "@ductura/ui";

import { LoadAlert } from "../../states/States";

import row from "./bank.module.css";
import { commentBankMessages as text } from "./messages.hr";
import { BANK_KINDS, insertIntoComment, searchBank, type BankEntry, type BankKind, type CommentBankPort } from "./model";
import { commentBankPort } from "./port";

/**
 * „Iz banke”: a button that opens the teacher's comment bank (search, kind filter) and puts the
 * chosen entry into a text field the caller owns. The result keeps the field's limit
 * (insertIntoComment); the bank is read when the dialog opens, and a failed read is not an empty bank.
 */
export default function BankPicker({ value, limit, onChange, port = commentBankPort, disabled = false }: {
  /** The text now in the field. */
  value: string;
  /** The field's limit in characters (code points). */
  limit: number;
  onChange: (next: string) => void;
  port?: CommentBankPort;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<readonly BankEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<BankKind | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void port.read()
      .then((read) => { if (!active) return; setEntries(read.kind === "ready" ? read.entries : null); setFailed(read.kind !== "ready"); })
      .catch(() => { if (active) { setEntries(null); setFailed(true); } });
    return () => { active = false; };
  }, [open, port, attempt]);

  const close = () => setOpen(false);
  const insert = (entry: BankEntry) => { onChange(insertIntoComment(value, entry.body, limit)); close(); };
  const shown = entries === null ? [] : searchBank(entries, query, kind);

  return (
    <>
      <Button tone="quiet" disabled={disabled} onClick={() => { setEntries(null); setFailed(false); setQuery(""); setKind(null); setOpen(true); }}>
        {text.pickerOpen}
      </Button>
      <Dialog open={open} title={text.pickerTitle} onClose={close} actions={<Button tone="quiet" onClick={close}>{text.pickerClose}</Button>}>
        {entries === null ? (
          failed
            ? <LoadAlert body={text.bankUnavailable} retry={{ label: text.retry, onRetry: () => { setFailed(false); setAttempt((n) => n + 1); } }} />
            : <p role="status">{text.bankLoading}</p>
        ) : (
          <>
            <SearchField fill label={text.search} value={query} onChange={setQuery} />
            <Select label={text.kindFilter} value={kind ?? ""} placeholder={text.allKinds}
              options={BANK_KINDS.map((item) => ({ value: item, label: text.kinds[item] }))}
              onChange={(event) => setKind(event.target.value === "" ? null : (event.target.value as BankKind))} />
            {entries.length === 0 ? <p className="note">{text.emptyBank}</p> : shown.length === 0 ? <p className="note">{text.noMatch}</p> : (
              <ul className="list" role="list">
                {shown.map((entry) => (
                  <li key={entry.id} className={`item ${row.row}`}>
                    <span className={row.text}>
                      <strong className={row.title}>{entry.title}{entry.label === null ? null : <> ({entry.label})</>}</strong>
                      <span className={row.body}>{entry.body}</span>
                    </span>
                    <span className={row.acts}><Button size="small" onClick={() => insert(entry)}>{text.pickerInsert}</Button></span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Dialog>
    </>
  );
}
