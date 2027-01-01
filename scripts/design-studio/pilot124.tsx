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
  ['Krizni menadžment','Analiza krizne komunikacije',2,'in_progress',820],
  ['Metodologija istraživanja','Nacrt istraživanja',4,'not_started',0],
  ['Poslovna etika','Etičke dvojbe u poslovanju',6,'in_progress',456],
  ['Digitalni marketing','Plan digitalne kampanje',10,'not_started',0],
  ['Upravljanje projektima','Procjena rizika projekta',15,'in_progress',1230],
  ['Ekonomika poduzeća','Analiza poslovnog rezultata',-2,'submitted',1860],
  ['Međunarodno poslovanje','Usporedba tržišta',-5,'submitted',1456],
] as const
const courses = tasks.map(([course,title,days], i) => ({
  id:uuid(20+i), name:course, academicYear:'2026/2027',
  teachers: [{id:uuid(40+i), givenName:'Ana', familyName:'Horvat', role:'holder'}],
  assignments:[{id:uuid(i),title:state==='long' ? title+' u kontekstu promjena na europskom tržištu i razvoja novih oblika poslovne suradnje' : title,
    dueAt:date(days), noticeFirst:i===1, workType:i%2?'essay':'seminar_paper'}],
}))
const ok = (body:unknown) => ({ok:true,status:200,body})
let first = true
async function studioCall(id:string,input:{params?:{assignmentId?:string}}) {
  switch (id) {
    case 'student.enrollments.get': return ok({enrollments:[]})
    case 'student.extension-requests-second.get': return ok({requests:[]})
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
      const task = courses.flatMap(c=>c.assignments).find(a=>a.id===assignmentId)
      return ok({assignmentId,templateVersion:2,version:1,title:task?.title ?? 'Strategije razvoja poduzeća',
        instructions:'Odaberite stvarni primjer, obrazložite ključne odluke i potkrijepite zaključke izvorima.',
        opensAt:date(-14),dueAt:task?.dueAt ?? date(30),readAt:date(-7),acknowledgedAt:date(-7),
        wordMin:1500,wordMax:2000,aiPolicy:'prohibited',aiPurposes:[]})
    }
    case 'student.mentored-assignments.get':
      return ok({assignments:state==='noMentor'||state==='empty'?[]:[
        {id:uuid(90),title:'Strategije razvoja poduzeća',dueAt:date(30),workType:'master_thesis',noticeFirst:false,mentor:{givenName:'Iva',familyName:'Horvat',id:uuid(91)}}
      ]})
    case 'student.assignment-work.get':
      return ok({assignments:[...tasks.map((row,i)=>({assignmentId:uuid(i),workState:row[3]})),{assignmentId:uuid(90),workState:'not_started'}]})
    case 'student.assignment-progress.get':
      return ok({assignments:tasks.map((row,i)=>({assignmentId:uuid(i),wordCount:row[4],lastEditedAt:row[4]?date(-i-1):null,hasFeedback:i===2,feedbackUnread:i===2}))})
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
document.addEventListener('click', event => {
  const link = event.target instanceof Element && event.target.closest('a[href]')
  if (!link || event.defaultPrevented || link.hasAttribute('download')) return
  const to = link.getAttribute('href')!
  if (!to.startsWith('/')) return
  event.preventDefault()
  studioRoute(to)
})
notePagePerson(owner)
installFakePlanServer()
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
  const [entries,set] = useState(tasks.slice(0,5).map((row,i)=>({
    id:uuid(i),text:i%2?'Rok za predaju':'Novi komentar',about:row[1],when:'Danas',at:date(-i/48),read:i>2,
    href:base+'/student/rad/'+uuid(i),kind:i%2?'deadline':'comment',
  })))
  const mark = ({id}:{id:string}) => set(all=>all.map(e=>e.id===id?{...e,read:true}:e))
  return <NotificationBell labels={{...labels,filterSnoozed:n=>'Odgođene ('+n+')'}} owner={owner}
    entries={entries} status="ready" unread={entries.filter(e=>!e.read).length}
    onMarkAll={()=>set(all=>all.map(e=>({...e,read:true})))} onOpenEntry={mark} onMarkRead={mark}
    settings={<NotificationSettingsForm notifications={port}/>}/>
}

function Preview() {
  const {t,app,ui} = useLocale()
  const places = placesFor('student',t,['student'])
  const open = useRef<()=>void>(null)
  useEffect(()=>{
    if (params.get('profil')==='1') window.dispatchEvent(new Event('ductura:settings-center',{cancelable:true}))
  },[])
  return <HostContext.Provider value={{base,role:'student',institution:null,accounts:['student'],page:{path}}}>
    <StudentBackground owner={owner} role="student" route={path}/>
    <StudentSearch searchHandle={open} role="student" navigate={studioRoute} pages={[...places,{href:'/profil',label:app.profile.open}]}/>
    <PinsProvider storeKey={null}><WithPins>{pins=>
      <SideShell name={t.app.name} title="Moji zadaci" role="student" railOwner={owner}
        homeHref={base+path} homeLabel="Početna" current={base+path}
        sideLabel={t.shell.sideNav} navLabel={t.shell.workNav} menuLabel={ui.sideShell.menu}
        railText={ui.sideShell.rail} themeLabel={t.shell.theme}
        items={studentPlaces(places,app.pages.conversations).map(item=>({...item,href:base+item.href}))}
        pins={pins.pins.map(pin=>({...pin,href:base+pin.href}))} onPinMove={pins.move} onPinRemove={pins.remove}
        person={{name,role:t.shell.role.student}} profile={{label:app.profile.open,href:base+'/profil'}}
        settingsCenter="account" profilePanel={section=><ProfileSettings notifications={port} inline={{section,name}}/>}
        help={className=><AppearanceButton className={className}/>}
        tools={<><SearchTrigger onOpen={()=>open.current?.()}/><Notifications/></>}>
        <HomePage/>
      </SideShell>
    }</WithPins></PinsProvider>
  </HostContext.Provider>
}
createRoot(document.getElementById('root')!).render(<LocaleProvider><AppearanceProvider><Preview/></AppearanceProvider></LocaleProvider>)
