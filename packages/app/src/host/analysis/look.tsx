"use client";

import { Button, Card, DataTable, type ButtonProps, type DataTableColumn } from "@ductura/ui";
import { createContext, useContext, type ReactNode } from "react";

import look from "../student/look/look.module.css";
import { RuledTable } from "../shared/ruled-table/RuledTable";
import study from "../student/study/study.module.css";
import styles from "./look.module.css";

/** The page is one for both roles; only the student's stands on paper (student/look). A teacher keeps the cards. */
export const StudentLook = createContext(false);
export const useStudentLook = (): boolean => useContext(StudentLook);

/** A titled part of a step: a card for a teacher, open on the page or (`paper`) a sheet for a student. */
export function Part({ title, paper = false, children }: { title: string; paper?: boolean; children: ReactNode }) {
  const student = useStudentLook();
  if (!student) return <Card title={title} level={2}>{children}</Card>;
  return (
    <section className={paper ? `${study.sheet} ${styles.sheet}` : `${study.fields} ${styles.part}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** A button of the page; `main` is the one gold button of a student's step. */
export function Act({ main = false, ...props }: ButtonProps & { main?: boolean }) {
  if (!useStudentLook()) return <Button {...props} />;
  const { tone, busy, children, className: _, ...rest } = props;
  const quiet = tone === "ghost" || tone === "secondary";
  return <button type="button" {...rest} className={quiet ? look.link : `${look.btn} ${main ? look.main : ""}`} aria-busy={busy || undefined} disabled={busy || rest.disabled}>{children}</button>;
}

export function Table<Row>(props: { caption: string; columns: DataTableColumn<Row>[]; rows: readonly Row[]; rowKey: (row: Row) => string; empty: string }) {
  return useStudentLook() ? <RuledTable {...props} /> : <DataTable {...props} />;
}
