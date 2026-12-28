import {personKey} from "../../shell/pins/pins";

export type Note={ids:string[];text:string};
export type Book=Record<string,Note[]>;
const token=/^[a-z0-9]{1,12}$/;
export function bookKey(scope:string){
  return "ductura.elementNotes.v1."+personKey({role:"notebook",institutionSlug:null,displayName:scope});
}
// Only short opaque screen and element IDs travel with privately written text.
// Never import object keys, labels, route parameters or account IDs as selectors.
export function checkBook(value:unknown):Book{
  if(!value||typeof value!=="object"||Array.isArray(value))throw Error();
  const result:Book=Object.create(null);
  for(const [screen,rows] of Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0)){
    if(!token.test(screen)||!Array.isArray(rows))throw Error();
    result[screen]=rows.map(row=>{
      if(!row||typeof row.text!=="string"||row.text.length>600||!Array.isArray(row.ids)||!row.ids.length||
          !row.ids.every((id:unknown)=>typeof id==="string"&&token.test(id)))throw Error();
      return {ids:[...new Set<string>(row.ids)].sort(),text:row.text};
    });
  }
  return result;
}
export function readBook(key:string){
  return checkBook(JSON.parse(localStorage.getItem(key)??"{}"));
}
