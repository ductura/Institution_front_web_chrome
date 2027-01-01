import {RegionSettings} from '../../packages/app/src/host/settings/region/RegionSettings'
import {ShortcutsSettings} from '../../packages/app/src/host/settings/shortcuts/ShortcutsSettings'
import {REGION_KEYS} from '../../packages/app/src/host/settings/region/region'
import {NOTIFICATION_KINDS,type NotificationSettings} from '../../packages/app/src/i18n'
import {NotificationSettingsForm} from '../../packages/app/src/host/shell/notifications/NotificationSettingsForm'
import {DigestSettings} from '../../packages/app/src/host/shell/notifications/DigestSettings'
import {QuietHoursSettings} from '../../packages/app/src/host/shell/notifications/QuietHoursSettings'
import React,{useEffect,useRef,useState} from 'react'
import {createPersonalStore} from '../../packages/app/src/host/settings/personal/store'
import {useViewDefaults} from '../../packages/app/src/host/settings/views/use-view-defaults'
import {TeachingDefaultsSettings} from '../../packages/app/src/host/settings/teaching/TeachingDefaultsSettings'
import {CalendarFeedSettings} from '../../packages/app/src/host/settings/calendar/CalendarFeedSettings'
import type {CalendarFeedPort,FeedState} from '../../packages/app/src/host/settings/calendar/port'
import type {ShellRole} from '../../src/components/shell/nav'
import type {PersonalSetting} from '../../src/client/personal-settings'

const statusNames=['Bez oznake','Na mreži','Zauzet(a)','Odsutan(na)']
const roleNames:Record<string,string>={student:'Student',teacher:'Nastavnik',admin:'Administrator',operator:'Operater',engineer:'Mrežni inženjer',appadmin:'Admin aplikacije'}
function sample(){
 const values=new Map<string,PersonalSetting>()
 for(const [key,value] of Object.entries({
  'notifications.digest':'off','notifications.digest_hour':8,'notifications.reminder_offsets':'off',
  'notifications.quiet.enabled':false,'notifications.quiet.start_minute':1320,'notifications.quiet.end_minute':420,'notifications.quiet.weekend':false
 }))values.set(key,{key,value,bound:null,source:'personal',updatedAt:null})
 const updateBadges=()=>{
  const a=document.documentElement.dataset
  const get=(key:string)=>values.get('notifications.'+key)?.value
  const time=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
  a.previewQuiet=get('quiet.enabled')?time(Number(get('quiet.start_minute')))+' – '+time(Number(get('quiet.end_minute'))):'Isključeni'
  a.previewDigest=get('digest')==='off'?'Isključen':(get('digest')==='daily'?'Dnevno':'Tjedno')+' · '+time(Number(get('digest_hour'))*60)
  a.previewKinds=NOTIFICATION_KINDS.filter(k=>settings[k]).length+' od '+NOTIFICATION_KINDS.length
 }
 let settings=Object.fromEntries(NOTIFICATION_KINDS.map(k=>[k,true])) as NotificationSettings
 updateBadges()
 const notifications={
  read:async()=>({kind:'ready',settings} as const),
  save:async(value:NotificationSettings)=>{settings=value;updateBadges();return {kind:'saved',settings} as const}
 }
 const store=createPersonalStore({
  async read(){return {kind:'ready',values:[...values.values()]}},
  async save(changes){
   for(const {key,value} of changes){
    if(value===null)values.delete(key)
    else values.set(key,{key,value,bound:null,source:'personal',updatedAt:null})
   }
   updateBadges()
   return {kind:'saved',values:[...values.values()],changed:changes.map(x=>x.key)}
  }
 },null,null)
 let feed:FeedState={active:false,createdAt:null}
 const create=async(ids:readonly string[]=[])=>{
  const createdAt=new Date().toISOString()
  feed={active:true,createdAt}
  return {kind:'created' as const,createdAt,url:'https://example.invalid/ductura/'+(ids.join('-')||'svi')+'-'+Date.now()+'.ics'}
 }
 const calendar:CalendarFeedPort={
  read:async()=>({kind:'ready',state:feed}),
  courses:async()=>({kind:'ready',courses:['A','B','C'].map(id=>({id,name:'Kolegij '+id}))}),
  create,createForCourses:create,
  revoke:async()=>{feed={active:false,createdAt:null};return {kind:'revoked',state:feed}}
 }
 return {store,calendar,notifications,other:true,reviewed:false,photo:'',scale:1,status:0}
}
type Sample=ReturnType<typeof sample>
const profiles=new Map<string,Sample>()
export function getSample(key:string){
 if(!profiles.has(key))profiles.set(key,sample())
 return profiles.get(key)!
}
const lines:Record<string,string>={
 camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 home:'M3 11l9-8 9 8v10h-6v-7H9v7H3z',
 paper:'M5 3h10l4 4v14H5z M14 3v5h5M8 12h8M8 16h6',
 calendar:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M7 14h2M12 14h2M7 17h2',
 sort:'M4 5h10M4 11h7M4 17h4M17 7v13m-4-4 4 4 4-4',
 check:'m4 12 5 5L20 6', next:'m9 6 6 6-6 6', close:'M6 6l12 12M6 18 18 6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l4 2',
 list:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
 week:'M3 5h18v14H3zM9 5v14M15 5v14',az:'M3 13l4-9 4 9m-6-3h4m4 1h7l-7 9h7'
}
const viewArt:Record<string,React.ReactNode>={
 home:<><path fill="#66b2fa" d="M4 10h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path fill="#346ab1" d="m1 11 11-10 11 10-2 2-9-8-9 8Zm8 10v-8h6v8Z"/></>,
 calendar:<><rect x="2" y="4" width="20" height="18" rx="4" fill="#ff957e"/><path fill="#a44243" d="M2 9V7q0-3 3-3h14q3 0 3 3v2ZM6 12h3v3H6zm5 0h3v3h-3zm5 0h2v3h-2zM6 17h3v2H6z"/><path stroke="#ffd3b9" strokeWidth="2.5" d="M7 3v3m10-3v3"/></>,
 paper:<><path fill="#a795fd" d="M4 2h11l5 5v15H4Z"/><path fill="#6153b1" d="M14 2v6h6ZM7 11h10v2H7zm0 5h7v2H7Z"/></>,
 sort:<><path fill="#69d0c0" d="M2 4h12v3H2zm0 6h9v3H2zm0 6h6v3H2Z"/><path fill="#249382" d="M16 5h3v11h4l-5.5 6-5.5-6h4Z"/></>,
 done:<><circle cx="12" cy="12" r="10" fill="#52bf98"/><path fill="none" stroke="#146c58" strokeWidth="2.8" d="m7 12 3 3 7-7"/></>,
 clock:<><circle cx="12" cy="12" r="10" fill="#efb351"/><path fill="none" stroke="#91572a" strokeWidth="2.5" d="M12 6v6l4 2"/></>,
 week:<><rect x="2" y="4" width="20" height="16" rx="3" fill="#7665d3"/><path fill="#c0b3ff" d="M5 7h3v10H5zm6 0h3v6h-3zm6 0h2v8h-2Z"/></>,
 list:<path stroke="#57b7e9" strokeWidth="3" d={lines.list}/>,
 az:<path stroke="#efa45d" strokeWidth="2.5" d={lines.az}/>
}
function SymbolP({id}:{id:string}){return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round">{viewArt[id]?<g stroke="none">{viewArt[id]}</g>:<path d={lines[id]}/>}</svg>}
function Face({model,name,role,base}:{model:Sample,name:string,role:string,base:string}){
 const input=useRef<HTMLInputElement>(null)
 const [photo,show]=useState(model.photo),[scale,zoom]=useState(model.scale),[status,mark]=useState(model.status)
 const [message,tell]=useState(''),[bad,fail]=useState('')
 const request=useRef(0)
 useEffect(()=>()=>{request.current++},[])
 function update(src:string,factor:number,presence:number){
  if(model.photo&&model.photo!==src)URL.revokeObjectURL(model.photo)
  Object.assign(model,{photo:src,scale:factor,status:presence});show(src);zoom(factor);mark(presence)
  document.dispatchEvent(new CustomEvent('ductura:profile-preview',{detail:{src,factor,presence,label:statusNames[presence]}}))
 }
 async function pick(file?:File){
  if(!file)return
  const token=++request.current
  fail('');tell('')
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>2*1024*1024){fail('Odaberi PNG ili JPEG do 2 MB.');return}
  const src=URL.createObjectURL(file)
  const img=new Image();img.src=src
  try{await img.decode()}catch{URL.revokeObjectURL(src);if(token===request.current)fail('Fotografiju nije moguće otvoriti. Odaberi drugu.');return}
  if(token!==request.current){URL.revokeObjectURL(src);return}
  update(src,1,model.status);tell('Fotografija je vidljiva u pregledu.')
 }
 return <div className="pfFace">
  <div className="pfPerson">
   <button type="button" className="pfPortrait" aria-label="Odaberi fotografiju" onClick={()=>input.current?.click()}><span>{photo?<img src={photo} alt="" style={{transform:'scale('+scale+')'}}/>:name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</span><i><SymbolP id="camera"/></i></button>
   <div><strong>{name}</strong><small>{role} · {statusNames[status]}</small></div>
  </div>
  <input hidden ref={input} type="file" accept="image/png,image/jpeg" onChange={e=>{void pick(e.target.files?.[0]);e.target.value=''}}/>
  <div className="pfUpload"><button type="button" onClick={()=>input.current?.click()}>{photo?'Promijeni fotografiju':'Dodaj fotografiju'}</button>
   {photo?<button type="button" onClick={()=>{request.current++;update('',1,status);fail('');tell('Fotografija je uklonjena iz pregleda.')}}>Ukloni</button>:<small>PNG ili JPEG · do 2 MB</small>}</div>
  {photo&&<label className="pfZoom">Uvećanje<input type="range" min="1" max="2.5" step=".05" value={scale} onChange={e=>update(photo,Number(e.target.value),status)}/>{Math.round(scale*100)} %</label>}
  {bad&&<p role="alert">{bad}</p>}
  <fieldset><legend>Dostupnost</legend>
   {statusNames.map((label,i)=><label className="pfStatus" key={label}><input type="radio" name="pf-status" checked={i===status} onChange={()=>{update(photo,scale,i);tell('Status u pregledu · '+label)}}/><i data-presence={i}/>{label}{i===status&&<SymbolP id="check"/>}</label>)}
  </fieldset>
  <small>Ime dolazi iz prijave preko AAI@EduHr. <a href={base+'/moja-prava'}>Moja prava</a></small>
  <span className="pfAnnounce" role="status">{message}</span>
 </div>
}
const options:Record<string,string[]>={
 pocetna:['Početna','Sažetak obaveza i novosti','home'],radovi:['Radovi','Izravno na popis radova','paper'],kalendar:['Kalendar','Rokovi i događaji','calendar'],
 rok:['Po roku','Najbliži rokovi na vrhu','clock'],izmjena:['Po zadnjoj izmjeni','Prvo nedavno uređeni radovi','sort'],naziv:['Po nazivu','Abecednim redom od A do Ž','az'],
 tjedan:['Tjedan','Sedam dana u jednom prikazu','week'],mjesec:['Mjesec','Svi dani tekućeg mjeseca','calendar'],popis:['Popis','Događaji redom po datumu','list']
}
function Picker({caption,icon,keys,value,onPick}:{caption:string,icon:string,keys:readonly string[],value:string,onPick:(key:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const current=options[value]||[value,'',icon]
 return <><button className="pfSetting" type="button" aria-haspopup="dialog" onClick={()=>{
  const d=ref.current!;d.showModal();d.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
 }}>
  <SymbolP id={icon}/><span>{caption}</span><b>{current[0]}</b><SymbolP id="next"/>
 </button>
 <dialog ref={ref} className="pfChooser" aria-label={caption} onKeyDown={e=>e.stopPropagation()} onCancel={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close()}}}>
  <div className="pfHeading"><strong>{caption}</strong><button type="button" aria-label="Zatvori" onClick={()=>ref.current?.close()}><SymbolP id="close"/></button></div>
  {keys.map(key=>{const [label,desc,glyph]=options[key]||[key,'',icon];return <button key={key} className="pfOption" type="button" aria-pressed={key===value} onClick={()=>{onPick(key);ref.current?.close()}}>
    <SymbolP id={glyph}/><span>{label}<small>{desc}</small></span>{value===key&&<SymbolP id="check"/>}
  </button>})}
 </dialog></>
}
function Defaults({model,role}:{model:Sample,role:ShellRole|null}){
 const v=useViewDefaults(role,model.store)
 return <>
  {v.startPage.offered.length>1?<Picker caption="Stranica nakon prijave" icon="home" keys={v.startPage.offered} value={v.startPage.effective} onPick={x=>void v.startPage.save(x)}/>:<p className="pfFixed"><SymbolP id="home"/>Početna stranica određena je ulogom.</p>}
  <Picker caption="Redoslijed radova" icon="sort" keys={['rok','izmjena','naziv']} value={v.worksSort.effective} onPick={x=>void v.worksSort.save(x as 'rok'|'izmjena'|'naziv')}/>
  <Picker caption="Prikaz kalendara" icon="calendar" keys={['tjedan','mjesec','popis']} value={v.calendar.effective} onPick={x=>void v.calendar.save(x as 'tjedan'|'mjesec'|'popis')}/>
  <button type="button" role="switch" aria-checked={v.showCompleted.value} className="pfSetting" onClick={()=>void v.showCompleted.save(!v.showCompleted.value)}><SymbolP id="done"/><span>Prikaži završene radove i zadatke</span><i/></button>
 </>
}
function DeviceStudy({model,section}:{model:Sample,section:string}){
 const [other,showOther]=useState(model.other)
 const [confirm,ask]=useState(false)
 const [reviewed,review]=useState(model.reviewed)
 const history=section==='postavke-povijest',trust=section==='postavke-povjerenje'
 const overview=section==='postavke-sigurnost',alerts=section==='postavke-upozorenja'
 return <div className="pfStudy accountStudy">
  <small className="sampleCaption">Ogledni podaci · bez promjena na računu</small>
  {overview&&<dl><dt>Prijava</dt><dd>AAI@EduHr</dd><dt>Dodatna potvrda</dt><dd>Uključena</dd><dt>Aktivne sesije</dt><dd>{other?2:1}</dd><dt>Nova upozorenja</dt><dd>{reviewed?0:1}</dd></dl>}
  {trust&&<p>Aktivna prijava sama po sebi ne znači da je uređaj pouzdan. Ovdje vidiš uređaje na kojima je prijava još otvorena.</p>}
  {history&&<p>Prikazane su aktivne prijave. Završene i neuspješne prijave nisu uključene.</p>}
  {!alerts&&!overview&&<div className="deviceLine"><SymbolP id="home"/><span>Ovaj preglednik<small>Trenutačna sesija · {window.innerWidth} × {window.innerHeight} px</small></span><i>Aktivna</i></div>}
  {alerts&&<h3>{reviewed?'Pregledano':'Za pregled'}</h3>}
  {(alerts||other)&&<details open={alerts}>
   <summary>{alerts?'Prijava s novog uređaja':'Safari na iPadu'}<small>Jučer u 18:42</small></summary>
   <p>{alerts?'Safari na iPadu · ':''}{other?'Sesija je aktivna.':'Sesija je završena u pregledu.'}</p>
   {alerts&&<button type="button" onClick={()=>{model.reviewed=!reviewed;review(!reviewed)}}>{reviewed?'Vrati među nepregledane':'Označi kao pregledano'}</button>}
   {other&&(confirm?<div className="confirmSession"><p>Završiti oglednu sesiju na iPadu? Ovaj će preglednik ostati prijavljen.</p>
   <button type="button" onClick={()=>ask(false)}>Odustani</button><button type="button" onClick={()=>{model.other=false;showOther(false);ask(false)}}>Završi sesiju</button></div>:<button type="button" onClick={()=>ask(true)}>Završi oglednu sesiju</button>)}
  </details>}
  {!other&&!alerts&&<p role="status">Nema drugih aktivnih sesija u pregledu.</p>}
  {overview&&<p>Detalje pojedine prijave pronaći ćeš u Aktivnim sesijama.</p>}
 </div>
}
type Props={role:ShellRole|null,base:string,inline?:{name:string|null,section:string|null},children:React.ReactNode}
export function ProfileStudy({role,base,inline,children}:Props){
 const [active,set]=useState(document.documentElement.dataset.settingsStudy==='b')
 useEffect(()=>{
  const root=document.documentElement
  const sync=()=>set(root.dataset.settingsStudy==='b')
  const observer=new MutationObserver(sync);observer.observe(root,{attributes:true,attributeFilter:['data-settings-study']});sync()
  return ()=>observer.disconnect()
 },[])
 useEffect(()=>{
  if(!active)return
  const root=document.documentElement
  const sample=getSample(root.dataset.previewProfileRole||role||'')
  if(role==='student')return
  const syncClock=()=>{
   const v=sample.store.snapshot().values
   root.dataset.previewZone=String(v.get(REGION_KEYS.timeZone)?.value??'Europe/Zagreb')
   root.dataset.previewClock=String(v.get(REGION_KEYS.timeFormat)?.value??'24h')
  }
  const clock=(e:Event)=>{const f=(e as CustomEvent).detail;if(f==='12h'||f==='24h')void sample.store.save(REGION_KEYS.timeFormat,f)}
  const off=sample.store.subscribe(syncClock)
  document.addEventListener('ductura:preview-clock',clock)
  syncClock()
  return ()=>{off();document.removeEventListener('ductura:preview-clock',clock)}
 },[active,role])
 const section=inline?.section
 const identity=document.documentElement.dataset.previewProfileRole||role||""
 if(!active||!inline||!section||!Object.hasOwn(roleNames,identity)||!['postavke-ime','postavke-prikazi','postavke-nastava','postavke-kalendar','postavke-obavijesti','postavke-tisina','postavke-sazetak','postavke-sesije','postavke-sigurnost','postavke-povijest','postavke-povjerenje','postavke-upozorenja','postavke-vidljivost','postavke-regija','postavke-precaci'].includes(section))return <>{children}</>
 const model=getSample(identity)
 if(['postavke-sesije','postavke-sigurnost','postavke-povijest','postavke-povjerenje','postavke-upozorenja'].includes(section))return <DeviceStudy section={section} key={identity+section} model={model}/>
 if(section==='postavke-precaci'||section==='postavke-regija')return <div data-preview-preferences="" className="prefsStudy" key={identity+section}>
  <small className="sampleCaption">Odabir u pregledu vrijedi do osvježavanja.</small>
  {section==='postavke-precaci'?<ShortcutsSettings store={model.store}/>:<RegionSettings store={model.store}/>}
 </div>
 if(['postavke-obavijesti','postavke-tisina','postavke-sazetak'].includes(section))return <div className="pfStudy ntStudy" data-pf={section} key={identity+section}>
  {section==='postavke-tisina'?<QuietHoursSettings store={model.store}/>:section==='postavke-sazetak'?<DigestSettings store={model.store}/>:<NotificationSettingsForm alone personal={model.store} notifications={model.notifications}/>}
  <small className="pfInfo">Ogledne postavke vrijede do osvježavanja. Obavijesti se ne šalju.</small>
 </div>
 const displayName=identity==='admin'&&inline.name==='Nastavnik A'?'Administrator A':(inline.name==='Račun'?null:inline.name)||roleNames[identity]||'Moj profil'
 const face=section==='postavke-ime'||section==='postavke-vidljivost',calendar=section==='postavke-kalendar'&&role==='student'
 const ui=face?<Face model={model} name={displayName} role={roleNames[identity]||identity} base={base}/>:
  calendar?<CalendarFeedSettings port={model.calendar}/>:section==='postavke-nastava'&&role==='teacher'?<TeachingDefaultsSettings store={model.store}/>:
  section==='postavke-prikazi'?<Defaults model={model} role={role}/>:null
 if(!ui)return <>{children}</>
 return <div className="pfStudy" data-pf={section} key={identity+section}>
  {section==='postavke-vidljivost'&&<p>Ovdje možeš promijeniti fotografiju i status. Odabir publike za pojedina polja nije dostupan.</p>}
  {calendar&&<p className="pfInfo">Ogledna veza služi za isprobavanje. Ne povezuje vanjski kalendar.</p>}
  {ui}
  {!calendar&&<small className="pfInfo">{face?'Fotografija i status ostaju samo u ovoj kartici do osvježavanja.':'Odabir se čuva u pregledu do osvježavanja.'}</small>}
 </div>
}
