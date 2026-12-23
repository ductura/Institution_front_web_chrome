/**
 * For `initialFocus` of a `sheet` dialog the person writes in. The sheet's own first stop is its close X, so without this
 * the caret would not wait in the field. It is read when the dialog opens; with no field the X keeps the focus.
 */
export const firstField: { readonly current: HTMLElement | null } = {
  get current() {
    const open = document.querySelectorAll<HTMLElement>("dialog[open]");
    return open[open.length - 1]?.querySelector<HTMLElement>("input:not([type=hidden], :disabled), textarea:not(:disabled), select:not(:disabled)") ?? null;
  },
};
