import FacultySettingsRoute from "../../../../../src/host/institution/faculty-settings/routes";

/** NF-7 OA-9: the faculty's assistant settings, read only. */
export default function Page() {
  return <FacultySettingsRoute view="assistant" />;
}
