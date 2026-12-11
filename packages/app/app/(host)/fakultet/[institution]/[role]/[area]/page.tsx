import StudentHome from "../../../../student/moji-zadaci/page";
import TeacherHome from "../../../../nastavnik/moji-kolegiji/page";

/**
 * SignedInHost admits the faculty home only for the institution and role in the session. The address names the
 * role and the home (NAZ-ULOGE-ADRESE): /fakultet/<slug>/student/moji-zadaci, /fakultet/<slug>/nastavnik/moji-kolegiji.
 */
export default async function FacultyHome({ params }: { params: Promise<{ role: string; area: string }> }) {
  const { role, area } = await params;
  if (role === "student" && area === "moji-zadaci") return <StudentHome />;
  if (role === "nastavnik" && area === "moji-kolegiji") return <TeacherHome />;
  return null;
}
