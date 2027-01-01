// R-14: the moments of one work, read from its summary and details, for the questions of both pages.
import type { MomentPort } from "../../shared/moment-questions/MomentQuestions";
import type { N10Port } from "../n10/model";
import { momentsOf } from "./moments";

export function momentPortOf(port: Pick<N10Port, "summary" | "details">): MomentPort {
  return {
    async moments(documentId) {
      const [summary, details] = await Promise.all([port.summary(documentId), port.details(documentId)]);
      // Without the details the list would silently lack the assistant and the imports, and two readers could see two lists.
      return summary.kind === "ok" && details.kind === "ok" ? momentsOf(summary.summary, details.details) : null;
    },
  };
}
