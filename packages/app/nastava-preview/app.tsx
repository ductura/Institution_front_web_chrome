import '@ductura/ui/fonts.css'
import '@ductura/ui/tokens.css'
import {createRoot} from 'react-dom/client'
import {useEffect,useState,useRef} from 'react'
import {SideShell} from '../../ui/src/components/side-shell/SideShell'
import {RailArt} from '../../ui/src/components/side-shell/rail-art'
import search from '../src/host/shell/search/StudentSearch.module.css'
import {NotificationBell} from '../../ui/src/components/notifications/NotificationBell'
import {bellLabels} from '../src/host/shell/notifications/text'
import content from './content.html?raw'
import './app.css'
const items=['moji-kolegiji','brz-put','radovi-uz-mentora','zbirni-pregled','kalendar'].map((path,i)=>({href:'/aplikacija/nastavnik/'+path,label:['Moji kolegiji','Brz put','Radovi uz mentora','Zbirni','Kalendar'][i]}))
const empty = new URLSearchParams(location.search).get("prazno") === "1"
const sample = empty ? [] : [
  {id:"work",kind:"submission",text:"Student je predao rad · Mediji i društvo",when:"12:40",href:"#7"},
  {id:"mentor",kind:"mentorship",text:"Novi zahtjev za mentorstvo · Dora Radić",when:"10:15",href:"#9"},
  {id:"journal",kind:"mentorship",text:"Dnevnik prakse za potpis · Mia Grgić",when:"09:00",href:"#10"},
]
function Inbox({frame}){
  const [entries, update] = useState(()=>sample.map(item=>({...item,read:false})))
  const mark = item => update(rows=>rows.map(row=>row.id===item.id?{...row,read:true}:row))
  return <NotificationBell entries={entries} status="ready"
    labels={{...bellLabels,empty:"Trenutačno nema obavijesti."}}
    unread={entries.filter(row=>!row.read).length}
    onMarkRead={mark} onMarkAll={()=>update(rows=>rows.map(row=>({...row,read:true})))}
    onOpenEntry={item=>{
      mark(item)
      frame.current?.contentWindow.postMessage({target:Number(item.href.slice(1)),request:item.id==="mentor"},"*")
    }}/>
}
const initial=Number(location.hash.slice(1))
function App(){
 const [label,setLabel]=useState("Moji kolegiji"),[page,setPage]=useState(1),frame=useRef(null)
 const destinations=[1,7,9,8,6]
 const active=[0,0,0,0,0,0,4,1,3,2,2][page]
 const run=n=>frame.current?.contentWindow.postMessage({target:destinations[n]||['search','profile','profile','profile'][n-5]},'*')
 const sync=()=>frame.current?.contentWindow.postMessage({vw:innerWidth/100,theme:document.documentElement.dataset.theme||'dark',pad:Math.min(95,Math.max(26,innerWidth*.05))+'px'},'*')
 useEffect(()=>{
 const change=e=>{
   if(e.source!==frame.current?.contentWindow)return
   const n=e.data?.screen
   if(Number.isInteger(n)&&n>=1&&n<=10){
     setPage(n);setLabel(e.data.title)
     document.title=e.data.title+' · Ductura'
     if(location.hash!=='#'+n)history.replaceState(null,'','#'+n)
   }
 }
 const click=e=>{
   const a=e.target.closest('a[href]');if(!a)return
   const url=a.getAttribute('href'),i=items.findIndex(v=>url===v.href)
   if(sample.some(item=>item.href===url)){e.preventDefault();return}
   if(!url.startsWith('/aplikacija/'))return
   e.preventDefault();run(i<0?8:i)
 }
 const key=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();run(5)}}
 const hash=()=>{const n=Number(location.hash.slice(1));if(n>=1&&n<=10)frame.current.contentWindow.postMessage({target:n},'*')}
 const watch=new MutationObserver(sync);watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
 addEventListener('message',change);document.addEventListener('click',click);document.addEventListener('keydown',key);addEventListener('resize',sync);addEventListener('hashchange',hash)
 return()=>{watch.disconnect();removeEventListener('message',change);document.removeEventListener('click',click);document.removeEventListener('keydown',key);removeEventListener('resize',sync);removeEventListener('hashchange',hash)}
 },[])
 return <SideShell name="Ductura" role="teacher" homeHref={items[0].href} homeLabel="Moji kolegiji" sideLabel="Bočna traka" navLabel="Nastava" menuLabel="Izbornik" themeLabel="Promijeni temu" items={items} current={items[active].href} title={label} ownMain
 context="Izmišljeni fakultet" person={{name:'Nastavnik A',role:'Nastavnik',status:{tone:'online',label:'Dostupan'}}}
 profile={{href:'/aplikacija/profil',label:'Postavke profila'}} links={[{href:'/aplikacija/kako-radi',label:'Kako Ductura radi'},{href:'/aplikacija/pristupacnost',label:'Izjava o pristupačnosti'},{href:'/aplikacija/moja-prava',label:'Moja prava'}]}
 tools={<><button type="button" className={search.button} aria-label="Pretraga" data-rail-label="Pretraga" data-rail-art="search" onClick={()=>run(5)}><RailArt name="search" className={search.art}/><span className={search.label}>Pretraga</span></button><Inbox frame={frame}/></>}
 account={(cls,art)=><button type="button" className={cls} onClick={()=>run(8)}>{art}Odjava</button>}>
 <main id="sadrzaj"><iframe ref={frame} title="Nastava" sandbox="allow-scripts allow-forms" onLoad={()=>{sync();if(initial>1&&initial<=10)frame.current.contentWindow.postMessage({target:initial},'*')}} srcDoc={empty ? content.replace('const fresh=false','const fresh=true') : content}/></main></SideShell>
}
createRoot(document.getElementById('root')).render(<App/>)
