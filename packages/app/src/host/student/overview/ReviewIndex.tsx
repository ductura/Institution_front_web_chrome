"use client";
import { useState } from "react";
import { appHref } from "@/components/index";
import { createApi } from "@/client/api";
import type { Base } from "../../../bases";
import type { TaskRow } from "../home/model";
import { readTasks, readReceived } from "../peer-review/read";
import look from "../look/look.module.css";
import { useRead } from "./Overview";
import styles from "./overview.module.css";

// Look up a single page only on demand. Neither review text nor reviewer identifiers enter the list.
export async function reviewCounts(ids: readonly string[], received: boolean, call = createApi()) {
  const counts = new Map<string, number>();
  let partial = false;
  for (let start=0; start<ids.length; start+=3) {
    await Promise.all(ids.slice(start,start+3).map(async id => {
      const result = received ? await readReceived(call,id) : await readTasks(call,id);
      if (result.kind === "signedOut") throw 401;
      if (result.kind !== "ok") { partial=true; return; }
      const n = "tasks" in result.view ? result.view.tasks.length : result.view.reviews.length;
      if (n) counts.set(id,n);
    }));
  }
  return {counts,partial};
}

type Props = {base:Base; rows:readonly TaskRow[]};
function Reviews({base,rows}:Props) {
  const [received,setReceived] = useState(false);
  const [offset,setOffset] = useState(0);
  const start = offset >= rows.length ? 0 : offset;
  const page = rows.slice(start,start+9);
  const ids = page.map(row=>row.id);
  const {value,notice}=useRead(()=>reviewCounts(ids,received),JSON.stringify([received,ids]));
  return <>
    <div className={styles.tools}>
      {[false,true].map(mode=><button type="button" className={look.btn} key={String(mode)} aria-pressed={mode===received}
        onClick={()=>{setReceived(mode);setOffset(0);}}>{mode?"Primljene":"Dodijeljene"}</button>)}
    </div>
    {notice}
    {value && <>
      {value.partial && <p role="status">Za dio zadataka recenzije nisu dostupne.</p>}
      {!value.partial && !value.counts.size && <p role="status">Na ovoj stranici nema recenzija.</p>}
      <ul className={styles.rows}>{page.filter(row=>value.counts.has(row.id)).map(row=>
        <li key={row.id}><div><strong>{row.title}</strong><small>{row.course}</small></div>
          <a className={look.link} href={appHref(base,"/student/zadatak/"+encodeURIComponent(row.id)+"/recenzija-radova"+(received?"/primljene":""))}>
            {received?"Primljene":"Dodijeljene"} ({value.counts.get(row.id)})</a>
        </li>)}</ul>
    </>}
    {rows.length>9 && <div className={styles.tools}>
      <button type="button" className={look.btn} disabled={!start} onClick={()=>setOffset(start-9)}>Prethodno</button>
      <span>Zadaci {start+1} – {start+page.length} od {rows.length}</span>
      <button type="button" className={look.btn} disabled={start+9>=rows.length} onClick={()=>setOffset(start+9)}>Sljedeće</button>
    </div>}
  </>;
}

export function ReviewIndex({base,rows}:Props){
  const [open,toggle]=useState(false);
  return <section><button type="button" className={look.btn} aria-expanded={open} onClick={()=>toggle(!open)}>Moje recenzije</button>
    {open && <Reviews base={base} rows={rows}/>}</section>;
}
