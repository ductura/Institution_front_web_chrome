// The initial document is already immutable. Let the browser paint the sheet
// before serializing it for the teacher. Hidden tabs may not get a frame.
export function scheduleOpeningPreview(signal: AbortSignal, edits: () => number, offer: () => void) {
  if (signal.aborted) return;
  const opening = edits();
  let frame: number | undefined;
  let finished = false;
  function cancel() {
    finished = true;
    clearTimeout(timer);
    if (frame !== undefined) cancelAnimationFrame(frame);
    signal.removeEventListener("abort", cancel);
  }
  function run() {
    if (finished) return;
    cancel();
    // A newer edit has its own normal publishing path.
    if (edits() === opening) offer();
  }
  let timer = setTimeout(run, 250);
  signal.addEventListener("abort", cancel, { once: true });
  if (typeof requestAnimationFrame === "function") {
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (finished) return;
      clearTimeout(timer);
      timer = setTimeout(run, 0);
    });
  }
}
