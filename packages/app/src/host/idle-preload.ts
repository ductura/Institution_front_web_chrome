// DAN-1571: only non-sensitive public assets may be warmed before sign-in.
// Missing network information is not a reason to guess that a connection is fast.
export interface PreloadConnection {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
  readonly downlink?: number;
}

export function mayWarmPublicRoute(connection: PreloadConnection | undefined, online: boolean, visible: boolean): boolean {
  return online && visible && connection?.saveData !== true &&
    connection?.effectiveType === "4g" &&
    (connection.downlink === undefined || connection.downlink >= 2);
}

export interface IdleBrowser {
  readonly document: Pick<Document, "readyState" | "visibilityState" | "addEventListener" | "removeEventListener">;
  readonly navigator: { readonly onLine: boolean; readonly connection?: PreloadConnection };
  addEventListener(type: "load", listener: () => void): void;
  removeEventListener(type: "load", listener: () => void): void;
  requestIdleCallback?: (callback: IdleRequestCallback) => number;
  cancelIdleCallback?: (id: number) => void;
}

/** Wait for load and genuine idle time. No timeout forces work on a busy device. */
export function schedulePublicWarmup(browser: IdleBrowser, warm: () => void): () => void {
  let cancelled = false;
  let idle: number | undefined;
  const eligible = () => mayWarmPublicRoute(browser.navigator.connection, browser.navigator.onLine, browser.document.visibilityState === "visible");
  const schedule = () => {
    if (cancelled || !eligible() || !browser.requestIdleCallback || !browser.cancelIdleCallback) return;
    idle = browser.requestIdleCallback((deadline) => {
      idle = undefined;
      if (!cancelled && eligible() && deadline.timeRemaining() > 0) warm();
    });
  };
  if (browser.document.readyState === "complete") schedule();
  else browser.addEventListener("load", schedule);
  return () => {
    cancelled = true;
    browser.removeEventListener("load", schedule);
    if (idle !== undefined) browser.cancelIdleCallback?.(idle);
  };
}
