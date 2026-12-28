import Gradebook from "../../../../../../src/host/teacher/gradebook/Gradebook";

export default async function Page({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <Gradebook key={courseId} courseId={courseId} />;
}
