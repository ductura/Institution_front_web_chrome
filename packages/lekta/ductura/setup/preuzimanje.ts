// Ductura (nije iz Lekte): u pregledniku klik na poveznicu s atributom download preuzima datoteku i
// ne navigira. happy-dom atribut zanemaruje i pokusa navigaciju na blob: adresu; kad test zamijeni
// globalni URL (tests/tool-ui.test.ts), happy-dom u konzolu ispise "URL is not a constructor".
// Ovdje se klik na takvu poveznicu ponasa kao u pregledniku: slusatelji klika rade, navigacije nema.
// Testovi s okruzenjem node nemaju window; tamo nema ni poveznica.
if (typeof window !== "undefined" && window.HTMLAnchorElement) {
  const proto = window.HTMLAnchorElement.prototype;
  const dispatch = proto.dispatchEvent;
  proto.dispatchEvent = function (this: HTMLAnchorElement, event: Event): boolean {
    if (event.type === "click" && this.hasAttribute("download")) {
      this.addEventListener("click", (e) => e.preventDefault(), { once: true });
    }
    return dispatch.call(this, event);
  };
}
