import type { ReactNode } from "react";
import ui from "./TeacherDashboard.module.css";

/** Keep headings, counts and actions aligned when a long title wraps. */
export function DashboardSection({ block, label, title, action, children, className }: {
  block: "week" | "priorities" | "catalogue";
  label: string;
  title: ReactNode;
  action: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return <section data-appearance-block={block} data-appearance-element={"teacher-"+block} aria-label={label} className={className}>
    <div className={ui.line}><h2>{title}</h2>{action}</div>
    {children}
  </section>;
}
