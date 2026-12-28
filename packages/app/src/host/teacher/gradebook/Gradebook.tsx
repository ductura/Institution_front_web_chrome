"use client";
import { useEffect, useState } from "react";
import { PageFrame, Button, Select, TextField } from "@ductura/ui";
import { readExtra } from "@/client/extra-reads";
import { appHref } from "@/components/shell/nav";
import { useHost } from "../../context";
import { book } from "./model";
import styles from "./grades.module.css";

export default function Gradebook({courseId}: {courseId: string}) {
  const {base} = useHost();
  const [data, setData] = useState<ReturnType<typeof book> | null | "error">(null);
  const [query, search] = useState("");
  const [filter, select] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setData(null);
    void readExtra("teacher.course-work-grades.get", {courseId}).then(book)
      .then(result => { if (live) setData(result); }).catch(() => { if (live) setData("error"); });
    return () => { live = false; };
  }, [courseId, attempt]);
  const rows = data && data !== "error" ? data.rows.filter(row =>
    (filter === "" || row.published === (filter === "public")) &&
    [row.givenName, row.familyName, row.assignmentTitle, row.groupName].join(" ").toLocaleLowerCase("hr").includes(query.trim().toLocaleLowerCase("hr"))
  ) : [];
  return <section className="page" data-role="teacher">
    <PageFrame title="Knjiga radnih ocjena" back={{href: appHref(base, `/nastavnik/moji-kolegiji/${encodeURIComponent(courseId)}`), label: "Natrag na kolegij"}}>
      <div className={styles.stack}>
        <p>Ovdje su radne ocjene. Službene ocjene unose se u ISVU.</p>
        {data === null ? <p role="status">Učitavam radne ocjene…</p> : data === "error" ?
          <div role="alert">Radne ocjene nisu dostupne. <Button onClick={() => retry(n => n + 1)}>Pokušaj ponovno</Button></div> : <>
          {data.hidden && <p className="meta">Zadaci sa skrivenim imenima izostavljeni su do otkrivanja imena.</p>}
          {data.rows.length > 0 && <div className={styles.filters}>
            <TextField label="Student, zadatak ili grupa" type="search" value={query} onChange={event => search(event.target.value)} />
            <Select label="Vidljivost" placeholder="Sve ocjene" value={filter} onChange={event => select(event.target.value)}
              options={[{value:"public",label:"Objavljene"},{value:"private",label:"Neobjavljene"}]} />
          </div>}
          {rows.length === 0 ? <p role="status">{data.rows.length ? "Nema rezultata za ovaj odabir." : "Nema dostupnih radnih ocjena."}</p> :
            <ul className={styles.list}>{rows.map(row => <li key={row.documentId}>
              <div><a href={appHref(base, `/nastavnik/rad/${encodeURIComponent(row.documentId)}`)}>{row.givenName === null ? "Rad bez imena" : row.givenName + " " + row.familyName}</a>
                <div className="meta">{[row.assignmentTitle,row.groupName].filter(Boolean).join(", ")}</div></div>
              <div><strong>{row.grade === "pass" ? "Položeno" : row.grade === "fail" ? "Nije položeno" : row.grade}</strong>
                {row.points && <span> ({row.points.value.toLocaleString("hr")} / {row.points.max.toLocaleString("hr")})</span>}
                <div className="meta">{row.published ? "Objavljeno" : "Neobjavljeno"}</div></div>
            </li>)}</ul>}
        </>}
      </div>
    </PageFrame>
  </section>;
}
