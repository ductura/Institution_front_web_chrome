import OperatorLogPage from "../../../../src/host/operator/operator-log/OperatorLogPage";

/** NF-O-DNEVNIK-WEB: the operator's log of actions; the host opens it only for the operator account (src/routes.ts). */
export default function Page() {
  return <OperatorLogPage />;
}
