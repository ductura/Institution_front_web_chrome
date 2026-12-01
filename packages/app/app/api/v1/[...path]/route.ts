// WEB-IP-LANAC (Codex on WEB#1334): the API proxy of the deployed host. Next serves only under the basePath, so
// a standalone Vercel deployment sends the root API path here (packages/app/vercel.json, API_REWRITE of
// src/rewrites.ts, adds the basePath), and this route passes it on to INSTITUTION_SERVER_URL with the signed address
// (src/client/edge-ip.ts). Behind the edge and on `next dev`/`next start`, the root path keeps the rewrite of
// src/rewrites.ts. A more specific route than the (host) catch-all, so it wins.
import { hostForwarder } from "../../../../../../src/client/server.ts";
import { BASE_PATH } from "../../../../src/bases.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const forward = hostForwarder(BASE_PATH);

export const GET = forward;
export const HEAD = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;
