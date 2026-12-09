// PERF-12: the text checks worker. Its whole work is `answerChecksRequest`, the same checks the page falls back to.
// It runs under the loader's own CSP (packages/app/next.config.ts): scripts of this origin only, no network.
import { answerChecksRequest, type ChecksRequest } from "../components/editor/review/checks-runner";

self.addEventListener("message", (event: MessageEvent<ChecksRequest>) => {
  self.postMessage(answerChecksRequest(event.data));
});
