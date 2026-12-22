import { readFileSync } from "node:fs";
import type ContractVectors from "../../../../src/client/migration-contract-vectors.generated.json";

// The same submitted document, assignment and student as the unmodified receipt.
const vectors = JSON.parse(readFileSync(
  new URL("../../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8",
)) as typeof ContractVectors;
const profile = vectors.find(v => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;
const body = vectors.find(v => v.route === "teacher.submission-receipt.get" && v.name === "potvrdeno")!.response.body;
if (!("receipt" in body) || !body.receipt) throw new Error("Missing signed receipt vector");
const payload = body.receipt.payload;
if (typeof payload.documentId !== "string") throw new Error("Missing document in receipt");

export const profileBody = { ...profile, roles: ["teacher"] };
export const signed = body;
export const revision = payload.revision;
export const documentId = payload.documentId;
export const assignmentId = payload.assignmentId;
export const studentId = payload.principalId;
export const receiptPath = `/api/v1/teacher/assignments/${assignmentId}/students/${studentId}/submission`;
