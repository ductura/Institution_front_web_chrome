import { Fold, Sheet, fill } from "../tool/Tool";
import styles from "../tool/tool.module.css";
import { DATA_SOURCES } from "./data-sources";
import { izvoriMessages } from "./messages.hr";

const t = izvoriMessages.catalogue;
const day = (iso: string) => iso.split("-").reverse().map(Number).join(". ") + ".";

/** TEH-254: the catalogue of public data sources, one folded entry each. Plain links: nothing is fetched. */
export default function Katalog() {
  return (
    <Sheet title={t.heading}>
      <p>{t.lead}</p>
      {DATA_SOURCES.map((source) => (
        <Fold key={source.id} name={source.name}>
          <ul className={styles.found}>
            <li><small>{t.data}</small>{source.data}</li>
            <li><small>{t.licence}</small>{source.licence}</li>
            <li><small>{t.attribution}</small>{source.attribution}</li>
            <li><small>{t.dating}</small>{source.dating}</li>
            <li><small>{t.limits}</small>{source.limits}</li>
            <li>
              <small>{fill(t.checked, { date: day(source.checked) })}</small>
              {source.links.map((link) => (
                <p key={link.href}><a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}<span className="visually-hidden"> {t.newTab}</span></a></p>
              ))}
            </li>
          </ul>
        </Fold>
      ))}
    </Sheet>
  );
}
