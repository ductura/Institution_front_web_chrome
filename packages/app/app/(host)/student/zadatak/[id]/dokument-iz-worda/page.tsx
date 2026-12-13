import { notFound } from "next/navigation";

import AddinWordPage from "../../../../../../src/host/student/addin-word/AddinWordPage";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Student: "Poveži dokument iz Worda" (PROC-DODATAK-WORD). A malformed id is the same 404 as another student's. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  return <AddinWordPage key={id} assignmentId={id.toLowerCase()} />;
}
