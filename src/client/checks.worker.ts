// PERF-12: the text checks worker. Keep one handler per worker so a cancellation reaches the running check.
// It runs under the loader's own CSP (packages/app/next.config.ts): scripts of this origin only, no network.
import { checksHandler, type ChecksMessage } from "../components/editor/review/checks-runner";

const handle = checksHandler((response) => self.postMessage(response));
self.addEventListener("message", (event: MessageEvent<ChecksMessage>) => {
  void handle(event.data).catch((error: unknown) => {
    // Even the small failure response could not be sent. A rejected promise alone would
    // leave the page waiting forever. Raise a worker error to release every pending slot.
    setTimeout(() => { throw error; }, 0);
  });
});
