// Runs before preview.js. In a compare.mjs frame it applies the theme, and keeps
// scrolling and clicks in step with the other version through the parent page.
globalThis.__dsAssets = new URL("../assets/", location.href).href;
if (window.name.startsWith("ds:")) {
  const { theme } = JSON.parse(window.name.slice(3));
  try { localStorage.setItem("ductura.theme", theme); } catch { /* the attribute below still applies */ }
  document.documentElement.dataset.theme = theme;
}
// Sync only inside the compare page: opened on its own, parent is this window and
// every click would be replayed here, closing whatever it had just opened.
if (window.name.startsWith("ds:") && parent !== window) {
  const send = message => parent.postMessage({ ds: true, ...message }, "*");
  const pathOf = node => {
    const steps = [];
    for (let at = node; at && at !== document.documentElement; at = at.parentElement) {
      const same = [...at.parentElement.children].filter(c => c.localName === at.localName);
      steps.unshift(at.localName + ":nth-of-type(" + (same.indexOf(at) + 1) + ")");
    }
    return steps.length ? "html>" + steps.join(">") : "";
  };
  const scrolled = new WeakMap();
  addEventListener("scroll", event => {
    const node = event.target === document ? document.documentElement : event.target;
    const last = scrolled.get(node);
    if (last && Math.abs(last[0] - node.scrollTop) < 2 && Math.abs(last[1] - node.scrollLeft) < 2) return;
    send({ scroll: pathOf(node), top: node.scrollTop, left: node.scrollLeft });
  }, true);
  addEventListener("click", event => {
    if (event.isTrusted) send({ click: pathOf(event.target.closest("button,a,summary,label,input,[role]") || event.target) });
  }, true);
  addEventListener("keydown", event => {
    if (event.isTrusted && event.key === "Escape") send({ key: "Escape" });
  }, true);
  addEventListener("message", ({ data, source }) => {
    if (source !== parent || !data?.ds) return;
    if (data.key) return void document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: data.key, bubbles: true }));
    const node = data.click !== undefined || data.scroll !== undefined
      ? data.click || data.scroll ? document.querySelector(data.click || data.scroll) : document.documentElement
      : null;
    if (!node) return;
    if (data.click !== undefined) return void node.click?.();
    scrolled.set(node, [data.top, data.left]);
    node.scrollTop = data.top;
    node.scrollLeft = data.left;
  });
}
