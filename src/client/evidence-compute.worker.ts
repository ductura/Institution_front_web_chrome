// PERF-6: the evidence worker. Its whole work is `answerComputeRequest`, the same code the page falls back to.
// It runs under the loader's own CSP (packages/app/next.config.ts): scripts of this origin only, no network.
import { answerComputeRequest, type ComputeRequest } from "../../packages/editor-core/src/editor/evidence-compute";

self.addEventListener("message", (event: MessageEvent<ComputeRequest>) => {
  void answerComputeRequest(event.data).then((response) => self.postMessage(response));
});
