/** A tool that works on the page itself closes the look, and "Sve postavke" next to or behind it. */
export function leaveForPage(){
  window.dispatchEvent(new Event("ductura:settings-leave"));
  window.dispatchEvent(new Event("ductura:appearance-close"));
}
