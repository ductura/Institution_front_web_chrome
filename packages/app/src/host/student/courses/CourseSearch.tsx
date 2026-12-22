"use client";

// VIZ-UPIS-MJESTO-3 (Daniel 30. 11.): the search over the student's courses. With a hit it lists the courses and jumps
// to the one chosen; with no hit the panel says so and offers the one quiet way into enrolling by code (the page
// /upis, the same flow as every other place). Prototype: pregled/koncepti/staklo-2/stol-upis-kodom.html, place 3.
import { SearchField } from "@ductura/ui";
import { useReturnState } from "../../shared/return-state";

import type { Base } from "../../../bases";
import { useEnrolRoute } from "./EnrolFallback";
import styles from "./courses.module.css";
import { coursesText as t } from "./messages.hr";
import { matchCourses, yearLabel } from "./model";

export function CourseSearch({ base, courses, onFocusCourse }: { base: Base; onFocusCourse?: ((id: string) => void) | undefined; courses: readonly { id: string; name: string; academicYear?: string }[] }) {
  const enrol = useEnrolRoute(base);
  const [query, setQuery] = useReturnState("courses:query", "");
  const hits = !query.trim() ? [] : matchCourses(courses.map(({ id, name, academicYear }) => {
    const detail = academicYear ? yearLabel(academicYear) : undefined;
    return {
      name: detail ? `${name} ${detail} ${academicYear}` : name,
      item: { id, label: name, detail },
    };
  }), query);
  const shown = query.trim();
  return (
    <SearchField
      className={styles.courseSearch}
      fill
      label={t.searchLabel}
      value={query}
      onChange={setQuery}
      maxLength={200}
      enterChoosesFirst={hits.length === 1}
      suggestions={[{ id: "courses", items: hits.map((hit) => hit.item) }]}
      emptyText={shown === "" ? undefined : t.searchNone.replace("{q}", shown)}
      emptyAction={{ label: t.searchEnrol, onSelect: enrol }}
      onSelectSuggestion={(item) => {
        onFocusCourse?.(item.id);
        const focusCourse = () => {
          const target = document.getElementById(`kolegij-${item.id}`);
          if (!target) return;
          target.scrollIntoView({ block: "start" });
          target.setAttribute("tabindex", "-1");
          // The field takes the focus back right after this callback; move it on once that has happened.
          queueMicrotask(() => target.focus({ preventScroll: true }));
        };
        if (onFocusCourse) requestAnimationFrame(focusCourse);
        else focusCourse();
      }}
    />
  );
}
