
export const compareText=(a:string,b:string):number=>a<b?-1:a>b?1:0;
export function canonicalStringify(v:unknown):string{
 if(v===null||typeof v!=="object")return JSON.stringify(typeof v==="number"?Math.round(v*1000)/1000:v)??"null";
 if(Array.isArray(v))return "["+v.map(canonicalStringify).join(",")+"]";
 const o=v as Record<string,unknown>;
 return "{"+Object.keys(o).sort(compareText).map(k=>JSON.stringify(k)+":"+canonicalStringify(o[k])).join(",")+"}";
}
export function fnv1a(s:string):string{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,"0")}
