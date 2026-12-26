import { TOUR_STEPS } from "./tour-steps";

const targets = TOUR_STEPS.map((step) => step.target).join(", ");

// IDE-R15: only remember which parts were used, never a field value or document content.
export function trackTourProgress(key: string) {
  const progressKey = key + ":used";
  const used = new Set<string>();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(progressKey) ?? "[]");
    if (Array.isArray(saved)) {
      for (const step of TOUR_STEPS) if (saved.includes(step.title)) used.add(step.title);
    }
  } catch { /* Continue with this visit only. */ }

  let wrote = false;
  function record(event: Event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const sheet = target.closest('.ProseMirror[contenteditable="true"]');
    // A click in the text is not writing. Nor is typing in it using the surrounding article.
    if (sheet && (wrote || event.type !== "input")) return;
    if (!sheet && !target.closest('button:enabled, a[href], summary, [role="tab"], select:enabled, input:enabled')) return;
    if (event.type === "click" && target.closest("select")) return;
    const part = (sheet ?? target).closest(targets);
    if (!part) return;
    const step = TOUR_STEPS.find((item) => part.matches(item.target));
    if (!step) return;
    if (sheet) wrote = true;
    if (used.has(step.title)) return;
    used.add(step.title);
    try {
      localStorage.setItem(progressKey, JSON.stringify([...used]));
    } catch { /* The in-memory set still shortens this visit. */ }
  }

  const events = ["click", "input", "change"];
  for (const name of events) document.addEventListener(name, record, true);
  return {
    remaining: () => TOUR_STEPS.filter((step) => !used.has(step.title)),
    stop() {
      for (const name of events) document.removeEventListener(name, record, true);
    },
  };
}
