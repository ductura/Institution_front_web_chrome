"use client";

import { Card, Checkbox, Select } from "@ductura/ui";

import fields from "../../shared/form/form-fields.module.css";
import { useLocale } from "../../../i18n";
import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";
import type { PersonalStore } from "../personal/store";
import type { PersonalSettingView } from "../personal/use-personal-setting";
import { CALENDAR_VIEWS, useViewDefaults, WORKS_SORTS } from "./use-view-defaults";

type Problem = PersonalSettingView<string>["problem"];

export function useProblemText() {
  const r = useLocale().app.profile.region;
  return (problem: Problem) => (problem === null ? undefined : problem === "signedOut" ? r.signedOut : r.failed);
}

/** One choice of the catalogue: saved on the server at once, shown only once the server kept it. */
export function ViewChoice<V extends string | number>({ label, value, values, names, view }: {
  label: string; value: V; values: readonly V[]; names: (value: V) => string;
  view: { readonly saving: boolean; readonly problem: Problem; readonly locked: boolean; readonly save: (value: V) => unknown };
}) {
  const r = useLocale().app.profile.region;
  const problemText = useProblemText();
  return (
    <Select
      label={label}
      value={String(value)}
      hint={view.locked ? r.locked : undefined}
      error={problemText(view.problem)}
      busy={view.saving}
      disabled={view.locked}
      options={values.map((v) => ({ value: String(v), label: names(v) }))}
      onChange={(event) => {
        const next = values.find((v) => String(v) === event.target.value);
        if (next !== undefined && next !== value) void view.save(next);
      }}
    />
  );
}

/**
 * POST-WEB-ZADANI-PRIKAZI-IZGLED: "Zadani prikazi" in the profile. The page after
 * sign-in (only the role's own pages), the order of works, the calendar view and
 * whether the completed items show, kept on the person's account
 * (POST-WEB-ZADANI-PRIKAZI-LOGIKA). The rows per list page are not offered until a
 * list reads them; a saved number stays on the account.
 */
export function ViewDefaultsSettings({ role, store }: { role: ShellRole | null; store?: PersonalStore }) {
  const v = useLocale().app.profile.views;
  const r = useLocale().app.profile.region;
  const problemText = useProblemText();
  const views = useViewDefaults(role, store);

  return (
    <Card level={2} title={v.heading}>
      <p>{v.hint}</p>
      <div className={fields.fields}>
        {/* A role with only the home to offer has nothing to choose. */}
        {views.startPage.offered.length > 1 ? (
          <ViewChoice label={v.startPage} value={views.startPage.effective} values={views.startPage.offered}
            names={(value) => v.startPages[value]} view={views.startPage} />
        ) : null}
        <ViewChoice label={v.worksSort} value={views.worksSort.effective} values={WORKS_SORTS}
          names={(value) => v.worksSorts[value]} view={views.worksSort} />
        <ViewChoice label={v.calendar} value={views.calendar.effective} values={CALENDAR_VIEWS}
          names={(value) => v.calendars[value]} view={views.calendar} />
        <Checkbox
          label={v.showCompleted}
          checked={views.showCompleted.value}
          disabled={views.showCompleted.locked || views.showCompleted.saving}
          hint={views.showCompleted.locked ? r.locked : undefined}
          error={problemText(views.showCompleted.problem)}
          onChange={(event) => void views.showCompleted.save(event.target.checked)}
        />
      </div>
    </Card>
  );
}
