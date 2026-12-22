import { SkicaPage } from "../../../../../src/host/student/skica/SkicaPage";

/** A skica: a blank work kept only on the student's device. */
export default async function Page({ params }: { params: Promise<{ skicaId: string }> }) {
  const { skicaId } = await params;
  return <SkicaPage skicaId={skicaId} />;
}
