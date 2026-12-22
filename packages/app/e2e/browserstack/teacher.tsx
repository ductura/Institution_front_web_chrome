import { createRoot } from "react-dom/client";
import CourseAnnouncements from "../../src/host/teacher/n04/announcements/CourseAnnouncements";
import "@ductura/ui/tokens.css";

// Exercise the real composer, its mobile Dialog and its draft store. No write can leave this fixture.
createRoot(document.getElementById("app")!).render(
  <main style={{ padding: 16 }}>
    <CourseAnnouncements courseId="c1" courseName="Seminar" groupName="Grupa A" groupOverview
      port={{
        groups: async () => [{ id: "g1", name: "Grupa A" }],
        post: async () => { throw Error("Unexpected post"); },
      }}
      read={async () => ({ kind: "ready", page: { announcements: [], nextBefore: null } })} />
  </main>,
);
