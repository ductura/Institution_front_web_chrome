import HelpGuidePage from "../../../../src/host/help/HelpGuidePage";
import { adminGuideHr } from "../../../../src/host/institution/guide/messages.hr";

/** UPUTE-NASTAVNIK-ADMIN: the administrator's guide; the host opens it only for the administrator's role (src/routes.ts). */
export default function Page() {
  return <HelpGuidePage guide={adminGuideHr} testId="admin-guide" />;
}
