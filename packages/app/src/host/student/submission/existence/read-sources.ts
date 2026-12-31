// E12: the literature of the text the server holds, the one that would be submitted. Read only when the student opens
// the check, through the generated client; a text that does not hash to what the server named is never used (textOf).
import { createApi } from "../../../../../../../src/client/api.ts";
import { textOf } from "../../../../../../../src/components/student/Submission.tsx";
import { bibSources, citePlaces, type BibSource, type CitePlace } from "../../../editor/bibliography/student/bibliography-model";
import { submittedEditorContent } from "../submitted-editor";

type Call = ReturnType<typeof createApi>;

export type SourcesRead =
  | { readonly kind: "ready"; readonly sources: readonly BibSource[]; readonly places: readonly CitePlace[] }
  | { readonly kind: "signedOut" | "unavailable" };

export async function readWorkSources(assignmentId: string, call: Call = createApi({ protocol: "1" })): Promise<SourcesRead> {
  try {
    const result = await call("evidence.open.post", { params: undefined, query: undefined, body: { assignmentId } });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    const { document, documentHash } = result.body;
    if (await textOf(document, documentHash) === null) return { kind: "unavailable" };
    const bytes = Uint8Array.from(atob(document), (char) => char.charCodeAt(0));
    const content = submittedEditorContent(JSON.parse(new TextDecoder().decode(bytes)))?.content as Parameters<typeof bibSources>[0];
    if (!content) return { kind: "unavailable" };
    return { kind: "ready", sources: bibSources(content), places: citePlaces(content) };
  } catch {
    return { kind: "unavailable" };
  }
}
