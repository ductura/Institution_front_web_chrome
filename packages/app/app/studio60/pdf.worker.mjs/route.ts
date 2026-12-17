import { studioPdfModule } from "../../../../../scripts/studio-pdf";

export const dynamic = "force-static";

export function GET() {
  return studioPdfModule("worker");
}
