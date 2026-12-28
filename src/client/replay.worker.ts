// REPRO-BRZINA-WEB (PR B): the replay worker. Its whole work is `answerReplay`, over the same checks the page falls back
// to. It runs under the loader's own CSP (packages/app/next.config.ts): scripts of this origin only, no network.
import { answerReplay } from "./replay-record/replay-answer";
import type { ReplayRecord } from "./replay-record/replay-player";

self.addEventListener("message", (event: MessageEvent<ReplayRecord>) => {
  void answerReplay(event.data, (message) => self.postMessage(message));
});
