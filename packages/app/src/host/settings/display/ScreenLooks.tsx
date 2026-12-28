"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {PAGES,pathMatches} from "../../../routes";
import "./screen-looks.css";

const roles={student:"Student",teacher:"Nastavnik",admin:"Administrator",operator:"Operater"};
type Role=keyof typeof roles;
type Rules={base:number;links:Record<string,number>};
type Props={storage:string;route:string;role?:string|null;names:string[];active:number;choose:(index:number)=>void;ready?:boolean};

// Persist only a role, a registered path pattern and look positions. No input URL, slug, ID or user-entered name.
const pages=PAGES.filter(page=>!page.public);
export function identify(route:string,role:Props["role"]){
  const path=(route.split(/[?#]/,1)[0]||"/student/moji-zadaci").replace(/^\/aplikacija(?=\/)/,"").replace(/^\/fakultet\/[^/]+(?=\/)/,"").replace(/\/$/,"");
  const page=pages.find(p=>p.path===path)??pages.find(p=>pathMatches(p.path,path));
  const space=role && Object.hasOwn(roles,role)?role as Role:page?.roles[0]??"operator";
  return {key:page?space+":"+page.path:"",label:page?.label,role:roles[space]};
}

function load(key:string):Rules|null{
  try {
    const data=JSON.parse(localStorage.getItem(key)??"null");
    const valid=(n:unknown):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<10;
    if(!valid(data?.base))return null;
    const links:Rules["links"]={};
    for(const page of pages)for(const role of Object.keys(roles)){
      const id=role+":"+page.path;
      const n=data.links?.[id];
      if(valid(n))links[id]=n;
    }
    return Object.keys(links).length?{base:data.base,links}:null;
  }catch{return null;}
}

// A rename keeps its position. Deleting a look shifts later positions and removes links to it.
function reconcile(record:Rules|null,previous:string[],names:string[],fallback:number):Rules|null {
  if(!record)return null;
  const index=(n:number)=>previous.length>names.length ? names.indexOf(previous[n]??"") : n;
  const links:Rules["links"]={};
  for(const [key,n] of Object.entries(record.links)) {
    const next=index(n);
    if(names[next]!==undefined)links[key]=next;
  }
  const base=index(record.base);
  return Object.keys(links).length?{base:names[base]===undefined?fallback:base,links}:null;
}

export function useScreenLooks({storage,route,role,names,active,choose,ready=true}:Props){
  const key=storage+".screens";
  const screen=useMemo(()=>identify(route,role),[route,role]);
  const [saved,setSaved]=useState(()=>({key,value:load(key)}));
  const [temporary,warn]=useState(false);
  const prior=useRef<{key:string;screen:string;names:string[]} | undefined>(undefined);
  const stored=saved.key===key?saved.value:null;
  const linked=stored?.links[screen.key];
  const base=stored?.base??active;
  function save(value:Rules|null){
    setSaved({key,value});
    try{
      if(value)localStorage.setItem(key,JSON.stringify(value));
      else localStorage.removeItem(key);
      warn(false);
    }catch{warn(true);}
  }
  useEffect(()=>{
    const sync=(event:StorageEvent)=>{
      if(event.key===key || event.key===null)setSaved({key,value:load(key)});
    };
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{
    if(!ready)return;
    const last=prior.current;
    const entering=last?.key!==key || last.screen!==screen.key;
    const record=saved.key===key?saved.value:load(key);
    const rules=reconcile(record,last?.key===key?last.names:names,names,active);
    prior.current={key,screen:screen.key,names};
    if(saved.key!==key)setSaved({key,value:rules});
    if(!rules){
      if(record)save(null);
      return;
    }
    const match=rules.links[screen.key];
    // Apply only on entry. A manual change while viewing a pinned page must stay visible.
    const wanted=match??rules.base;
    if(entering && wanted!==active)choose(wanted);
    if(!entering && match===undefined)rules.base=active;
    if(JSON.stringify(record)!==JSON.stringify(rules))save(rules);
  },[active,choose,key,names,ready,saved,screen.key]);
  function bind(index:number|undefined){
    const links={...stored?.links};
    if(index===undefined)delete links[screen.key];
    else links[screen.key]=index;
    save(Object.keys(links).length?{base,links}:null);
    if((index??base)!==active)choose(index??base);
  }
  return {hint:linked===undefined?"Opći izgled":names[linked]??"Opći izgled",
    control:<div className="screenLooks">
      {screen.key ? <>
        <strong>{screen.label} ({screen.role})</strong>
        <label>Pri otvaranju
          <select disabled={!ready} value={linked??""} onChange={event=>bind(event.target.value===""?undefined:Number(event.target.value))}>
            <option value="">Opći izgled ({names[base]})</option>
            {names.map((name,i)=><option value={i} key={i}>{name}</option>)}
          </select>
        </label>
        <p>Odabir vrijedi za sve zaslone ove vrste u trenutačnoj ulozi i temi.</p>
        {linked!==undefined && <button type="button" onClick={()=>bind(undefined)}>Vrati opći izgled</button>}
        {temporary && <p role="status">Promjena vrijedi samo dok je stranica otvorena.</p>}
      </> : <p>Za ovaj zaslon vrijedi opći izgled.</p>}
    </div>};
}
