import { useEffect, useState } from "react";
import { Select } from "@ductura/ui";
import { createApi } from "@/client/api";
import { appHref } from "@/components/shell/nav";
import { useHost } from "../../../context";
import { readTeacherObjections, type ObjectionsList } from "../../work/rubric/objection-port";
import styles from "./today.module.css";

type Task = {id:string;label:string};
const labels = {received:"Zaprimljeno", answered:"Odgovoreno", corrected:"Ispravljeno"};
function Objections({id}:{id:string}) {
  const {base} = useHost();
  const [result, set] = useState<ObjectionsList | null>(null);
  const [state, filter] = useState("");
  useEffect(() => {
    let live = true;
    void readTeacherObjections(createApi(), id).then(next => { if (live) set(next); });
    return () => { live = false; };
  },[id]);
  if (!result) return <p role="status">Učitavam prigovore…</p>;
  if (result.kind !== "ready") return <p role="alert">Prigovori nisu dostupni.</p>;
  const rows = result.objections.filter(r => !state || r.state === state);
  return <>
    <Select label="Stanje prigovora" value={state} onChange={e => filter(e.target.value)} placeholder="Sva stanja"
      options={Object.entries(labels).map(([value,label]) => ({value,label}))}/>
    {!rows.length ? <p role="status">Nema prigovora za ovaj odabir.</p> :
      <ul className={styles.rows}>{rows.map(r => <li key={r.id}>
        <a href={appHref(base, `/nastavnik/rad/${encodeURIComponent(r.documentId)}`)}>
          {labels[r.state]}, {new Date(r.createdAt).toLocaleDateString("hr-HR",{timeZone:"Europe/Zagreb"})}, Otvori rad
        </a>
      </li>)}</ul>}
  </>;
}

export function ObjectionFilter({tasks}:{tasks:readonly Task[]}) {
  const [task, select] = useState("");
  return <details>
    <summary>Prigovori na ocjenu</summary>
    <Select label="Zadatak za pregled prigovora" value={task} placeholder="Odaberite zadatak" options={tasks.map(t => ({value:t.id,label:t.label}))}
      onChange={e => select(e.target.value)} />
    {tasks.some(t => t.id === task) && <Objections key={task} id={task} />}
  </details>;
}
