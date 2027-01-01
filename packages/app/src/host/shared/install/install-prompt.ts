/**
 * IDE-T5: the browser offers installation once, soon after the page loads, long before the settings page is
 * open. The offer is kept here until the button asks for it. Browsers that never fire it get no button.
 */
export type InstallPrompt = Event & { prompt(): Promise<unknown> };

let offered: InstallPrompt | null = null;
let listening = false;
const listeners = new Set<() => void>();

function keep(next: InstallPrompt | null): void {
  offered = next;
  for (const listener of listeners) listener();
}

export function captureInstallPrompt(): void {
  if (listening) return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    keep(event as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => keep(null));
}

export function installOffer(): InstallPrompt | null {
  return offered;
}

export function onInstallOffer(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** An offer may be used once, whatever the person answers. */
export function install(): void {
  const current = offered;
  if (!current) return;
  keep(null);
  void current.prompt();
}
