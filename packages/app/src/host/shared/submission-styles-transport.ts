// D-332: neither route is in the pinned contract yet, so the generated client cannot call it. Until the pin carries
// them every read answers "unavailable" and the pages say that the default style is shown. When the pin is raised,
// this file goes and both pages pass createApi() instead.
import type { SubmissionStylesCall } from "./submission-styles";

export const submissionStylesCall: SubmissionStylesCall = async () => ({ ok: false, status: 503 });
