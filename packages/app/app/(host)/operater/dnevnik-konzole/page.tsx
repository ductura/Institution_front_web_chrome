import ConsoleLogPage from "../../../../src/host/operator/console-log/ConsoleLogPage";

/** KONZ-PRIKAZ-WEB: the console's log of actions; the host opens it only for the operator account (src/routes.ts). */
export default function Page() {
  return <ConsoleLogPage />;
}
