import type { ComponentPropsWithRef } from "react";

/** A single dismiss target. Keep the caller's label, focus ref and click guard. */
export function CloseButton({ "aria-label": label = "Zatvori", ...props }: Omit<ComponentPropsWithRef<"button">, "children">) {
  return (
    <button type="button" {...props} aria-label={label} data-dismiss="">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
    </button>
  );
}
