import { writeExchange, type ExchangeCommand } from "@/client/studio-exchange";
import { answerWithKey } from "./request-key";

/** `writeExchange` whose new entry carries a request key: repeated after a lost answer it is not recorded twice. */
export function writeExchangeOnce(documentId: string, command: ExchangeCommand, current: () => boolean): ReturnType<typeof writeExchange> {
  return writeExchange(documentId, command, current,
    write => answerWithKey(`work.studio-exchange.post:${documentId}:${command.lane}`, command, write));
}
