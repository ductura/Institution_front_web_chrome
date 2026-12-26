const ASSIGNMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![\s\S])/;

/** @param {string} assignmentId @param {string} base */
export function studentReplayPath(assignmentId, base) {
  if (!ASSIGNMENT_ID.test(assignmentId)) throw new Error('Neispravan identifikator oglednog zadatka.');
  return `${base}/student/radni-prostor/${assignmentId}/reprodukcija`;
}

/** Pick one existing text work from the student's own published list. @param {unknown} body */
export function studentReplayWork(body) {
  if (!body || typeof body !== 'object' || !('works' in body) || !Array.isArray(body.works)) {
    throw new Error('Popis oglednih radova ima neočekivan oblik.');
  }
  const works = body.works.filter((row) => row !== null && typeof row === 'object');
  const candidates = works.filter((row) => (
    typeof row.assignmentId === 'string' && ASSIGNMENT_ID.test(row.assignmentId) &&
    typeof row.workId === 'string' && row.workId.length > 0 && row.workId.trim() === row.workId &&
    row.noticeChangedSinceSeen === false &&
    (row.workKind === undefined || row.workKind === 'text') &&
    (row.documentKind === undefined || row.documentKind === 'text') &&
    Number.isSafeInteger(row.revision) && row.revision >= 0 &&
    works.filter((other) => other.assignmentId === row.assignmentId).length === 1
  ));
  const ongoing = candidates.filter((row) => row.state === 'in_progress' && row.submittedAt === null);
  const submitted = candidates.filter((row) => row.state === 'submitted' && typeof row.submittedAt === 'string' && Number.isFinite(Date.parse(row.submittedAt)));
  const chosen = ongoing.find((row) => row.revision > 0) ?? submitted.find((row) => row.revision > 0)
    ?? ongoing[0] ?? submitted[0];
  return chosen === undefined ? null : { assignmentId: chosen.assignmentId, documentId: chosen.workId };
}

/** @param {unknown} body @returns {'empty' | 'sessions'} */
export function replayViewKind(body) {
  if (!body || typeof body !== 'object' || !('replayFormat' in body) || body.replayFormat !== 'ductus-evidence-replay-v1' ||
    !('segmentCount' in body) || typeof body.segmentCount !== 'number' || !Number.isSafeInteger(body.segmentCount) || body.segmentCount < 0) {
    throw new Error('Čitanje reprodukcije vratilo je neočekivan odgovor.');
  }
  return body.segmentCount === 0 ? 'empty' : 'sessions';
}
