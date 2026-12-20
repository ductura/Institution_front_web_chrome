import type { ReactNode } from "react";
import ui from "./TeacherDashboard.module.css";

/** Keep headings, counts and actions aligned when a long title wraps. */
export function DashboardSection({ label, title, action, children, className }: {
  label: string;
  title: ReactNode;
  action: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return <section aria-label={label} className={className}>
    <div className={ui.line}><h2>{title}</h2>{action}</div>
    {children}
  </section>;
}
