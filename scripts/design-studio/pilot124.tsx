// Private WEB preview. Import product screens directly so edits appear on the next build.
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../packages/ui/src/fonts/faces.css'
import '../../packages/ui/src/tokens/tokens.css'
import '../../packages/ui/src/styles/reading-font.css'
import '../../packages/app/src/host/settings/display/appearance-settings.css'
import { notePagePerson } from '../../src/client/page-person'
import { LocaleProvider } from '../../packages/app/src/i18n/LocaleProvider'
import { NOTIFICATION_KINDS, useLocale } from '../../packages/app/src/i18n'
import { HostContext } from '../../packages/app/src/host/context'
import { AppearanceProvider, AppearanceButton, parseAppearance } from '../../packages/app/src/host/settings/display/Appearance'
import { StudentBackground } from '../../packages/app/src/host/settings/display/StudentBackground'
import { createPersonalStore } from '../../packages/app/src/host/settings/personal/store'
import { REGION_KEYS } from '../../packages/app/src/host/settings/region/region'
import { RegionSettings } from '../../packages/app/src/host/settings/region/RegionSettings'
import { ViewDefaultsSettings } from '../../packages/app/src/host/settings/views/ViewDefaultsSettings'
import { ShortcutsSettings } from '../../packages/app/src/host/settings/shortcuts/ShortcutsSettings'
import paneStyles from '../../packages/app/src/host/settings/pane/settings.module.css'
import { ProfileSettings } from '../../packages/app/app/(host)/profil/ProfileSettings'
import { SideShell } from '../../packages/ui/src/components/side-shell/SideShell'
import { NotificationBell } from '../../packages/ui/src/components/notifications/NotificationBell'
import { labels } from '../../packages/ui/src/components/notifications/notification-labels.fixture'
import { NotificationSettingsForm } from '../../packages/app/src/host/shell/notifications/NotificationSettingsForm'
import { PinsProvider, WithPins } from '../../packages/app/src/host/shell/pins/PinsContext'
import { StudentSearch, SearchTrigger } from '../../packages/app/src/host/shell/search/StudentSearch'
import { placesFor } from '../../packages/app/src/routes'
import { studentPlaces } from '../../packages/app/src/host/student/work/writing-places'
import { HomePage } from '../../packages/app/src/host/student/home/HomePage'
import { installFakePlanServer } from '../../packages/app/src/host/student/home/plan-fake.test-support'
import { write } from '../../packages/app/src/host/student/home/stored'

const params = new URLSearchParams(location.search)
const state = params.get('state')
const owner = 'a'.repeat(64)
const base = '/aplikacija'
const path = '/student/moji-zadaci'
const name = 'Student A'
const now = Date.now()
const date = (days:number) => new Date(now + days * 86400000).toISOString()
const uuid = (i:number) => '1c2d3e4f-5a6b-4c7d-8e9f-' + String(i+1).padStart(12,'0')
const tasks = [
  ['Kolegij A','Lokalni mediji i izborna kampanja','2026-11-08T23:59:00+01:00','in_progress',820],
  ['Kolegij B','Javna rasprava o školskom kurikulu','2027-01-15T23:59:00+01:00','not_started',0],
  ['Kolegij C','Esej o povjerenju u institucije','2026-10-01T23:59:00+02:00','submitted',1860],
] as const
const mentored = [
  {id:uuid(90),title:'Završni rad: tema',dueAt:'2027-06-15T23:59:00+02:00',workType:'bachelor_thesis',noticeFirst:false},
  {id:uuid(91),title:'Diplomski rad: tema',dueAt:'2027-09-30T23:59:00+02:00',workType:'master_thesis',noticeFirst:true},
].map(task=>({...task,mentor:{givenName:'Iva',familyName:'Horvat',id:uuid(92)}}))
const courses = tasks.map(([course,title,dueAt], i) => ({
  id:uuid(20+i), name:course, academicYear:'2026/2027',
  teachers: [{id:uuid(40+i), givenName:'Ana', familyName:'Horvat', role:'holder'}],
  assignments:[{id:uuid(i),title:state==='long' ? title+' u kontekstu promjena na europskom tržištu i razvoja novih oblika poslovne suradnje' : title,
    dueAt, noticeFirst:i===1, workType:i%2?'essay':'seminar_paper'}],
}))
const ok = (body:unknown) => ({ok:true,status:200,body})
let first = true
type Draft = {kind:string,reasonId:string,note:string,proposedAt:string,requestKey:string}
type RequestRow = Omit<Draft,'requestKey'> & {id:string,state:string,createdAt:string,decidedAt:string|null,response:null}
const requests = new Map<string,RequestRow[]>([[uuid(0),[{
  id:uuid(150),kind:'extension',reasonId:'justified',note:'Bolest u obitelji.',
  proposedAt:'2027-01-15T23:00:00.000Z',state:'pending',createdAt:'2026-12-10T09:15:00.000Z',decidedAt:null,response:null,
}]]])
async function studioCall(id:string,input:{params?:{assignmentId?:string,requestId?:string},body?:Draft}={}) {
  const key = input.params?.assignmentId
  const list = key ? requests.get(key) ?? [] : []
  switch (id) {
    case 'student.peer-review-tasks.get': {
      const index = [...tasks.map((_,i)=>uuid(i)),...mentored.map(row=>row.id)].indexOf(key ?? '')
      return ok({state:'open',tasks:index<0?[]:[
        {taskId:uuid(230+index),state:'pending',dueAt:date(index+2)},
        ...(index===2?[{taskId:uuid(240),state:'submitted',dueAt:date(-2)}]:[])
      ]})
    }
    case 'student.peer-reviews-received.get':
      return ok({reviews:key===uuid(2)?[{reviewId:uuid(241),submittedAt:date(-2),byRubric:[],general:'Jasno obrazložen zaključak.'}]:[]})
    case 'student.enrollments.get': return ok({enrollments:[]})
    case 'student.extension-requests-second.get': return ok({requests:list})
    case 'student.extension-request.delete': {
      const row = list.find(entry=>entry.id===input.params?.requestId)
      if (!row) return {ok:false,status:404,code:'not_found'}
      if (row.state!=='pending') return {ok:false,status:409,code:'already_decided'}
      row.state='withdrawn'
      row.decidedAt=new Date().toISOString()
      return ok({request:row})
    }
    case 'student.extension-request.post': {
      if (!key || !input.body?.requestKey) return {ok:false,status:400,code:'invalid'}
      const {kind,reasonId,note,proposedAt,requestKey} = input.body
      const previous = list.find(row=>row.id===requestKey)
      if (previous) return ok({request:previous})
      if (list.some(row=>row.state==='pending')) return {ok:false,status:409,code:'already_pending'}
      const request = {id:requestKey,kind,reasonId,note,proposedAt,state:'pending',
        response:null,createdAt:new Date().toISOString(),decidedAt:null}
      requests.set(key,[request,...list])
      return ok({request})
    }
    case 'student.assignments.get':
      if (state==='loading') return new Promise(() => {})
      if (state==='stopped') return {ok:false,status:403,code:'denied'}
      if (state==='error' && first) {
        first = false
        return {ok:false,status:503,code:'unavailable'}
      }
      return ok({courses:state==='empty'?[]:courses})
    case 'student.notice.get': {
      const assignmentId = input.params?.assignmentId
      const task = [...courses.flatMap(c=>c.assignments),...mentored].find(a=>a.id===assignmentId)
      return ok({assignmentId,templateVersion:2,version:1,title:task?.title ?? 'Zadatak',
        instructions:assignmentId===uuid(0)?'Usporedi kako dva lokalna medija izvještavaju o istoj izbornoj kampanji. Navedi izvore i obrazloži zaključke.':'Odaberite stvarni primjer, obrazložite ključne odluke i potkrijepite zaključke izvorima.',
        opensAt:date(-14),dueAt:new Date(task?.dueAt ?? date(30)).toISOString(),readAt:date(-7),acknowledgedAt:date(-7),
        wordMin:1500,wordMax:2000,aiPolicy:'prohibited',aiPurposes:[]})
    }
    case 'student.mentored-assignments.get':
      return ok({assignments:state==='noMentor'||state==='empty'?[]:mentored})
    case 'student.assignment-work.get':
      return ok({assignments:[...tasks.map((row,i)=>({assignmentId:uuid(i),workState:row[3]})),...mentored.map(task=>({assignmentId:task.id,workState:'not_started'}))]})
    case 'student.assignment-progress.get':
      return ok({assignments:tasks.map((row,i)=>({assignmentId:uuid(i),wordCount:row[4],lastEditedAt:row[4]?date(-i-1):null,hasFeedback:i===0,feedbackUnread:i===0}))})
    default: return {ok:false,status:404,code:'not_found'}
  }
}

function studioRoute(to:string) {
  const url = new URL(to,location.origin)
  if (url.origin !== location.origin || parent === window) return
  const path = url.pathname.replace(/^\/aplikacija(?=\/)/,'') + url.search + url.hash
  parent.dispatchEvent(new CustomEvent('studio-action',{detail:{event:'route',path,source:window,primary:true}}))
}
Object.assign(window, {studioCall,studioRoute})

// The same controls as the app, with an in-memory port for the preview only.
type SampleSetting = ReturnType<ReturnType<typeof createPersonalStore>['snapshot']>['values'] extends ReadonlyMap<string,infer T> ? T : never
const sampleValues = new Map<string,SampleSetting>()
const demoPreferences = createPersonalStore({
  async read(){ return {kind:'ready',values:[...sampleValues.values()]} },
  async save(changes){
    for(const {key,value} of changes){
      if(value===null)sampleValues.delete(key)
      else sampleValues.set(key,{key,value,source:'personal',updatedAt:null,bound:null})
    }
    return {kind:'saved',values:[...sampleValues.values()],changed:changes.map(item=>item.key)}
  }
},null,null)
const updateClock = () => {
  const values=demoPreferences.snapshot().values
  const root=document.documentElement
  root.dataset.previewZone=String(values.get(REGION_KEYS.timeZone)?.value??'Europe/Zagreb')
  root.dataset.previewClock=String(values.get(REGION_KEYS.timeFormat)?.value??'24h')
}
demoPreferences.subscribe(updateClock)
updateClock()
document.addEventListener('ductura:preview-clock',event=>{
  const format=(event as CustomEvent).detail
  if(document.documentElement.dataset.settingsStudy==='b' && (format==='12h'||format==='24h'))
    void demoPreferences.save(REGION_KEYS.timeFormat,format)
})
function LocalPreferences({section}:{section:string}){
  return <div className={paneStyles.inlineProfile} data-preview-preferences="">
    <div>
      <p data-study-hint="session">Odabir vrijedi samo u ovom pregledu i nestaje nakon ponovnog učitavanja.</p>
      {section==='postavke-prikazi'?<ViewDefaultsSettings role="student" store={demoPreferences}/>:
       section==='postavke-precaci'?<ShortcutsSettings store={demoPreferences}/>:<RegionSettings store={demoPreferences}/>}
    </div>
  </div>
}
document.addEventListener('click', event => {
  const link = event.target instanceof Element && event.target.closest('a[href]')
  if (!link || event.defaultPrevented || link.hasAttribute('download')) return
  const to = link.getAttribute('href')!
  if (!to.startsWith('/')) return
  event.preventDefault()
  studioRoute(to)
})
notePagePerson(owner)
const plans = installFakePlanServer()
const steps = ['Odabir teme','Izvori','Nacrt','Pisanje','Provjera','Predaja']
plans.seed(uuid(0), steps.slice(1).map((text,i)=>({text,id:'step-'+i,done:i<3})))
plans.seed(uuid(90), steps.map((text,i)=>({text,id:'thesis-'+i,done:i===0})))
write('intro','done')
const theme = params.get('theme')
if (theme==='light'||theme==='dark') {
  const key = 'ductura.appearance.v1'
  localStorage.setItem(key,JSON.stringify({...parseAppearance(localStorage.getItem(key)),theme}))
}

let settings = Object.fromEntries(NOTIFICATION_KINDS.map(k=>[k,true]))
const port = {
  read:async()=>({kind:'ready',settings} as const),
  save:async (value:typeof settings) => ({kind:'saved',settings:settings=value} as const),
}
function Notifications() {
  const [entries,set] = useState(() => (state==='empty'?[]:[
    'Novi komentar','Rok za predaju','Predaja je zaprimljena','Nove upute',
    'Povratne informacije','Objavljen zadatak','Promjena roka','Podsjetnik',
  ]).map((text,i)=>{
    const task = i%tasks.length
    const feedback = i===0 || i===4
    const at = date(-i/8)
    return {id:uuid(130+i),text,about:tasks[task][1],when:new Date(at).toLocaleDateString('hr-HR'),
      time:new Date(at).toLocaleTimeString('hr-HR',{hour:'2-digit',minute:'2-digit'}),at,read:i>=7,
      href:base+(feedback?'/student/radni-prostor/'+uuid(task)+'/povratno':'/student/zadatak/'+uuid(task)),
      kind:feedback?'comment':'deadline'}
  }))
  const mark = ({id}:{id:string}) => set(all=>all.map(e=>e.id===id?{...e,read:true}:e))
  return <NotificationBell labels={{...labels,filterSnoozed:n=>'Odgođene ('+n+')'}} owner={owner}
    entries={entries} status="ready" unread={entries.filter(e=>!e.read).length}
    onMarkAll={()=>set(all=>all.map(e=>({...e,read:true})))} onOpenEntry={mark} onMarkRead={mark}
    settings={<NotificationSettingsForm notifications={port}/>}/>
}

function Preview() {
  // Enable local demo pins only while Design Live proposal B is showing.
  const [studyB,setStudyB] = useState(false)
  const [ended,setEnded] = useState(false)
  const [demoPins,setDemoPins] = useState(false)
  useEffect(()=>{
    const root = document.documentElement
    const sync = () => {
      setDemoPins(root.dataset.taskStudy === 'b')
      setStudyB(root.dataset.settingsStudy === 'b')
      if(root.dataset.settingsStudy !== 'b') setEnded(false)
    }
    const watch = new MutationObserver(sync)
    watch.observe(root,{attributes:true,attributeFilter:['data-task-study','data-settings-study']})
    sync()
    return () => watch.disconnect()
  },[])
  const {t,app,ui} = useLocale()
  const places = placesFor('student',t,['student'])
  const open = useRef<()=>void>(null)
  useEffect(()=>{
    if (params.get('profil')==='1') window.dispatchEvent(new Event('ductura:settings-center',{cancelable:true}))
  },[])
  if(ended && studyB) return <main data-demo-exit="">
    <h1>Ogledna sesija je završena</h1>
    <p>Odjava u ovom pregledu ne utječe na stvarni račun.</p>
    <button type="button" onClick={()=>setEnded(false)}>Ponovno otvori ogledni račun</button>
  </main>
  return <HostContext.Provider value={{base,role:'student',institution:null,accounts:['student'],page:{path}}}>
    <StudentBackground owner={owner} role="student" route={path}/>
    <StudentSearch searchHandle={open} role="student" navigate={studioRoute} pages={[...places,{href:'/profil',label:app.profile.open}]}/>
    <PinsProvider storeKey={demoPins ? 'ductura.design-live.student.demo-pins.v1' : null}><WithPins>{pins=>
      <SideShell taskDock name={t.app.name} title="Moji zadaci" role="student" railOwner={owner}
        homeHref={base+path} homeLabel="Početna" current={base+path}
        sideLabel={t.shell.sideNav} navLabel={t.shell.workNav} menuLabel={ui.sideShell.menu}
        railText={studyB?{...ui.sideShell.rail,theme:'Tema',themeDark:'Tamna',themeLight:'Svijetla'}:ui.sideShell.rail}
        {...(studyB?{account:(className:string|undefined,art:React.ReactNode)=><button type="button" data-demo-logout="" className={className} onClick={()=>setEnded(true)}>{art}<span>Odjava</span></button>}:{})} themeLabel={t.shell.theme}
        items={studentPlaces(places,app.pages.conversations).map(item=>({...item,href:base+item.href}))}
        pins={pins.pins.map(pin=>({...pin,href:base+pin.href}))} onPinMove={pins.move} onPinRemove={pins.remove}
        person={{name,role:t.shell.role.student}} profile={{label:app.profile.open,href:base+'/profil'}}
        settingsCenter="account" profilePanel={section=>studyB && ["postavke-prikazi","postavke-precaci","postavke-regija"].includes(section)?<LocalPreferences section={section}/>:<ProfileSettings notifications={port} inline={{section,name}}/>}
        help={className=><AppearanceButton className={className}/>}
        tools={<><SearchTrigger onOpen={()=>open.current?.()}/><Notifications/></>}>
        <HomePage/>
      </SideShell>
    }</WithPins></PinsProvider>
  </HostContext.Provider>
}
createRoot(document.getElementById('root')!).render(<LocaleProvider><AppearanceProvider><Preview/></AppearanceProvider></LocaleProvider>)
