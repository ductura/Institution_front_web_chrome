// ED-CIJELI (prototype toolbar2.js CMD "Prilagodi alatnu traku"): the palette asks the toolbar to open its own customise
// dialog through this event, so the palette needs no props from the bar. The bar that can answer says so.
export const TOOLBAR_REQUEST_EVENT = "ductura:toolbar-request";
export type ToolbarRequest = "customise";

/** Asks the toolbar for a dialog; false when no bar took it. */
export function requestToolbar(name: ToolbarRequest, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<ToolbarRequest>(TOOLBAR_REQUEST_EVENT, { detail: name, cancelable: true }));
}
