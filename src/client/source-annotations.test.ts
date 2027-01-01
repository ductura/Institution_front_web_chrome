import { expect, it, vi } from "vitest";
import { createSourceAnnotation, deleteSourceAnnotation, readSourceAnnotations } from "./source-annotations";

const sourceId = "0b9a8c52-3f4e-4d1a-8c3b-6a1f2e9d7c10";
const id = "5d2c7e11-9a3b-4f6d-9b2e-1c8a4f7e3d20";
const draft = { page: 2, quote: "Ogledni citat", textStart: 4, textEnd: 17, note: null };
const mark = { id, paragraph: null, ...draft };
const base = { baseUrl: "https://ductura.invalid" };
const answer = (status: number, body: unknown) =>
  vi.fn<typeof fetch>().mockImplementation(async () => Response.json(body, { status }));

it("reads the marks fresh and never turns a failed read into an empty list", async () => {
  const fetchImpl = answer(200, { annotations: [mark] });
  expect(await readSourceAnnotations("d", sourceId, { ...base, fetchImpl })).toEqual([mark]);
  expect(String(fetchImpl.mock.calls[0]![0])).toBe(`https://ductura.invalid/api/v1/works/d/sources/${sourceId}/annotations`);
  expect(fetchImpl.mock.calls[0]![1]?.cache).toBe("no-store");
  expect(await readSourceAnnotations("d", sourceId, { ...base, fetchImpl: answer(404, { code: "not_found" }) })).toBeNull();
  expect(await readSourceAnnotations("d", sourceId, { ...base, fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new Error("x")) })).toBeNull();
});

it("creates a mark with its place on the page", async () => {
  const fetchImpl = answer(201, mark);
  expect(await createSourceAnnotation("d", sourceId, draft, { ...base, fetchImpl })).toEqual(mark);
  expect(fetchImpl.mock.calls[0]![1]?.method).toBe("POST");
  expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual(draft);
  expect(await createSourceAnnotation("d", sourceId, draft, { ...base, fetchImpl: answer(503, { code: "unavailable" }) })).toBeNull();
});

it("deletes by annotation ID and treats an already removed mark as removed", async () => {
  const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
  expect(await deleteSourceAnnotation("d", sourceId, id, { ...base, fetchImpl })).toBe(true);
  expect(String(fetchImpl.mock.calls[0]![0])).toBe(`https://ductura.invalid/api/v1/works/d/sources/${sourceId}/annotations?annotationId=${id}`);
  expect(await deleteSourceAnnotation("d", sourceId, id, { ...base, fetchImpl: answer(404, { code: "not_found" }) })).toBe(true);
  expect(await deleteSourceAnnotation("d", sourceId, id, { ...base, fetchImpl: answer(503, { code: "unavailable" }) })).toBe(false);
});
