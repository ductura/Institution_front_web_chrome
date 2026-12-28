"use client";

import { Button, Select, TextField } from "@ductura/ui";
import { createApi, type Input } from "@/client/api";
import { searchable, type Found } from "../appointments/people-search";
import { AssignUnit, ConfirmStudy } from "./Changes";
import { Details } from "./Details";
import { useRef, useState } from "react";
import { Disclosure, Report, day, record, rows, text, word } from "./Report";

function useRefresh() {
  const [state,set]=useState({key:0,message:""});
  return {version:state.key, info:state.message && <p role="status">{state.message}</p>,
    reload:(message:string)=>set(prev=>({key:prev.key+1,message}))};
}

function PagedPeople({ expires }: { expires: boolean }) {
  const [page, change] = useState(1);
  const {version,info,reload} = useRefresh();
  return <>{info}<Report key={version} title={expires ? "Istek uloga u idućih 30 dana" : "Obveze bez važeće nastavničke uloge"}
    operation={expires ? "institution.role-expiries.get" : "institution.work-without-role.get"} params={{ page: String(page) }}>
    {data => {
      const people = rows(expires ? data.roles : data.people);
      const total = Number(data.total);
      return <>
        <p role="status">{total === 0 ? "Nema zapisa." : `Ukupno zapisa: ${total}. Stranica ${page}.`}</p>
        <ul>{people.map(person => {
          const name = person.name === null ? null : record(person.name);
          return <li key={text(person.personId) + (expires ? text(person.role) : "")}>
            <strong>{name ? text(name.givenName) + " " + text(name.familyName) : "Ime nije dostupno"}</strong>
            {expires ? <span>{word(person.role, { teacher: "Nastavnik", admin: "Administrator" })} — do {day(person.expiresAt)}</span>
              : <span>Mentorstva: {text(person.mentorships)}, povjerenstva: {text(person.committees)}, kolegiji: {text(person.courses)}</span>}
            <Details id={text(person.personId)} name={name ? text(name.givenName) + " " + text(name.familyName) : "Ime nije dostupno"}
              role={expires ? person.role : undefined} refresh={reload} />
          </li>;
        })}</ul>
        {page > 1 && <Button tone="secondary" onClick={() => change(page - 1)}>Prethodna stranica</Button>}
        {page * 100 < total && <Button tone="secondary" onClick={() => change(page + 1)}>Sljedeća stranica</Button>}
      </>;
    }}
  </Report></>;
}

function StudyStatus({roles=false}:{roles?:boolean}) {
  const [value, edit] = useState("");
  const [person, check] = useState("");
  const [found,results]=useState<Found|null|false>(null);
  const [loading,busy]=useState(false);
  const request=useRef(0);
  const valid = !roles && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.trim());
  const name=searchable(value);
  async function search(){
    if(valid) return check(value.trim());
    if(!name) return;
    const seq=++request.current;
    busy(true);
    results(null);
    check("");
    try {
      const result=await createApi()("institution.users-search.get",{query:roles ? {name,state:"active"} : {name,role:"student",state:"active"},params:undefined,body:undefined});
      if(seq===request.current) results(result.ok ? result.body : false);
    } catch { if(seq===request.current) results(false); }
    finally { if(seq===request.current) busy(false); }
  }
  const matches=found ? found.users.filter(u=>(roles || u.roles.includes("student")) && u.state==="active") : [];
  const selected=matches.find(u=>u.personId===person);
  return <>
    <form onSubmit={event => { event.preventDefault(); if(!loading) void search(); }}>
      <TextField label={roles ? "Ime osobe" : "Ime ili oznaka studenta"} hint={roles ? "Upišite barem dva slova. Uvid se bilježi." : "Upišite barem dva slova ili oznaku osobe. Uvid se bilježi."} value={value}
        onChange={event => { request.current++; busy(false); results(null); edit(event.target.value); check(""); }} />
      <Button type="submit" disabled={(!name && !valid) || loading}>{valid ? "Provjeri status" : roles ? "Pronađi osobu" : "Pronađi studenta"}</Button>
    </form>
    {found===false && <p role="alert">Pretraga nije dostupna.</p>}
    {found && !matches.length && <p role="status">Nema rezultata za navedeno ime.</p>}
    {found && found.more && <p>Suzite pretragu za ostale rezultate.</p>}
    {matches.map(user=>roles ? <UserDetail key={user.personId} user={user}/> : <div key={user.personId}>
      <Button tone="secondary" disabled={user.sameName} onClick={()=>check(user.personId)}>
        {user.name.givenName} {user.name.familyName} · Provjeri status
      </Button>
      {user.sameName && <p>Više osoba ima isto ime. Pretražite prema oznaci osobe.</p>}
    </div>)}
    {person && <StudentDetails key={person} person={person} selected={selected}/>}
  </>;
}

type User = Found["users"][number];
const names = {student:"Student",teacher:"Nastavnik",admin:"Administrator",network_engineer:"Mrežni inženjer"};
function UserDetail({user}:{user:User}) {
  const {version,info,reload}=useRefresh();
  const name=user.name.givenName+" "+user.name.familyName;
  return <section key={version}>
    <strong>{name}</strong>
    <p>{user.roles.map(role=>names[role]).join(" · ") || "Bez aktivne uloge"}</p>
    {info}
    {user.sameName ? <p>Više osoba ima isto ime. Izmjene nisu dostupne u rezultatima pretrage.</p> : <>
      {user.roles.filter(role=>role==="admin" || role==="teacher").map(role=><div key={role}>
        {names[role]} <Details id={user.personId} role={role} name={name} refresh={reload} />
      </div>)}
      {user.roles.includes("student") && <Disclosure label="Status studenta"><StudentDetails person={user.personId} selected={user}/></Disclosure>}
    </>}
  </section>;
}

function StudentDetails({person,selected}:{person:string;selected:User|undefined}){
  const {version,info,reload}=useRefresh();
  return <div>{info}<Report key={version} title={selected ? "Status studenta · "+selected.name.givenName+" "+selected.name.familyName : "Status studenta"} operation="institution.study-status.get" params={{ userId: person }}>{data => {
      const name=selected ? selected.name.givenName+" "+selected.name.familyName : person;
      if (data.status === null) return <><p>Još nema podataka o studiju.</p><ConfirmStudy userId={person} name={name} initial={null} reload={reload}/></>;
      const status = record(data.status);
      return <>
        <strong>{word(status.studyLevel, { undergraduate: "Prijediplomski studij", graduate: "Diplomski studij", integrated: "Integrirani studij" })}</strong>
        <p>Godina studija: {text(status.yearOfStudy)} od {text(status.programYears)}</p>
        <p>Izvor: {word(status.source, { aai: "AAI", isvu: "ISVU", institution: "Ustanova" })}. Zabilježeno {day(status.recordedAt)}</p>
        {status.source==="institution" ? <ConfirmStudy userId={person} name={name} initial={status as Input<"institution.study-status.post">["body"]} reload={reload}/>
          : <p>Podaci se mijenjaju u izvornom sustavu.</p>}
      </>;
    }}</Report></div>;
}

export function PeopleReports() {
  return <>
    <Disclosure label="Uloge koje uskoro istječu"><PagedPeople expires /></Disclosure>
    <Disclosure label="Obveze bez nastavničke uloge"><PagedPeople expires={false} /></Disclosure>
    <Disclosure label="Provjera statusa studenta"><StudyStatus /></Disclosure>
    <Disclosure label="Aktivne uloge po osobi"><StudyStatus roles /></Disclosure>
  </>;
}

export function CourseUnits({ year }: { year: string }) {
  const {version,info,reload} = useRefresh();
  const [unit, pick] = useState("");
  return <Disclosure label="Kolegiji po sastavnicama">
    {info}<Report key={version} title={`Nositelji kolegija za ${year}`} operation="institution.admin-course-units.get" params={{ academicYear: year }}>{data => {
      const units = rows(data.units).map(item => ({ value: text(item.unitId), label: text(item.name) }));
      const names = new Map(units.map(item => [item.value, item.label]));
      const courses = rows(data.courses).map(item => ({
        changeable:item.changeable===true, id: text(item.courseId), title: text(item.name), key: item.unitId === null ? item.runByUniversity ? "@university" : "@none" : text(item.unitId),
      })).filter(item => !unit || item.key === unit);
      return <>
        <Select label="Sastavnica" value={unit} options={[{ value: "", label: "Sve sastavnice" }, ...units,
          { value: "@university", label: "Sveučilište" }, { value: "@none", label: "Nije određeno" }]} onChange={event => pick(event.target.value)} />
        {!courses.length && <p role="status">Nema kolegija za ovaj odabir.</p>}
        <ul>{courses.map(course => <li key={course.id}><strong>{course.title}</strong>
          <span>{names.get(course.key) ?? (course.key === "@university" ? "Sveučilište" : "Nije određeno")}</span>
          {course.changeable && data.academicYear===year ? <AssignUnit courseId={course.id} title={course.title} year={year} current={course.key}
            options={data.universityMayRun===true ? [...units,{value:"@university",label:"Sveučilište"}] : units} reload={reload}/>
            : <span>Izvođač se više ne može promijeniti.</span>}
        </li>)}</ul>
      </>;
    }}</Report>
  </Disclosure>;
}
