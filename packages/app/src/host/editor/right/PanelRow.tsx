import type { ComponentProps } from "react";

import { StudentPanelIcon } from "./StudentPanelIcon";

/** One row of the Mentor tab ("Plan dorade", "Glasovne bilješke", "Portfelj napretka"): icon, name, count when it is known, arrow. */
export function PanelRow({ icon, name, count, title, onClick }: {
  icon: ComponentProps<typeof StudentPanelIcon>["name"]; name: string; count?: number | undefined; title?: string; onClick: () => void;
}) {
  return <button type="button" className="mentor-tab__row" data-row={icon} aria-haspopup="dialog" title={title} onClick={onClick}>
    <StudentPanelIcon name={icon} className="mentor-tab__clip" />
    <span>{name}</span>{count !== undefined && <b>{count}</b>}
    <StudentPanelIcon name="go" size={16} />
  </button>;
}
