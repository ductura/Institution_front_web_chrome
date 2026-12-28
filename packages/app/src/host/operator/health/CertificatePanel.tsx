import { Disclosure, Report, day, record, rows, text, word } from "../../institution/reports/Report";

const status = (state: unknown) => word(state, {
  ok: "U redu", expiring: "Uskoro istječe", expired: "Istekao", untrusted: "Nepouzdan",
  name_mismatch: "Naziv ne odgovara", unreachable: "Nije dostupan", missing: "Nedostaje",
  unavailable: "Nije dostupno", invalid: "Neispravno",
});

export default function CertificatePanel() {
  return <Disclosure label="Certifikati i domene">
    <Report title="Provjera domene" operation="ops.certificates.get">{data => <>
      <p>{text(data.domain)}, provjereno {day(data.checkedAt)}</p>
      <ul>{rows(data.certificates).map(c => <li key={text(c.host)}>
        <strong>{text(c.host)} — {status(c.state)}</strong>
        {c.validTo !== null && <span>Vrijedi do {day(c.validTo)}</span>}
      </li>)}</ul>
      <ul>
        <li>DNS — {status(record(data.dns).state)}</li>
        <li>SPF — {status(record(data.spf).state)}</li>
        <li>DMARC — {status(record(data.dmarc).state)}</li>
        {rows(data.dkim).map(d => <li key={text(d.selector)}>DKIM ({text(d.selector)}) — {status(d.state)}</li>)}
      </ul>
    </>}</Report>
  </Disclosure>;
}
