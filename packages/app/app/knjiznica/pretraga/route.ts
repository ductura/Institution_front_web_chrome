import { searchLibrary } from "../../../src/host/editor/search-library";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("content-type") !== "application/json" ||
      Number(request.headers.get("content-length")) > 2048) {
    return Response.json(null, { status: 403, headers });
  }
  const input = await request.json().catch(() => null);
  const hits = await searchLibrary(input?.q);
  return Response.json(hits, { status: hits === null ? 503 : 200, headers });
}
