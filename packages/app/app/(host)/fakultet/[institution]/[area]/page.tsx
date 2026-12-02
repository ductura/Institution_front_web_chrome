import StudentHome from "../../../zadaci/page";
import TeacherHome from "../../../nastavnik/page";

/** SignedInHost admits the faculty home only for the institution and role in the session. */
export default async function FacultyHome({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params;
  if (area === "zadaci") return <StudentHome />;
  if (area === "nastavnik") return <TeacherHome />;
  return null;
}
