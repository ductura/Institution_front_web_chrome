
import {fnv1a} from "./canonical";
export class BlockCache<T>{private m=new Map<string,T>();private max:number;constructor(max=2000){this.max=max}
 key(kind:string,text:string,ver:string):string{return ver+"|"+kind+"|"+fnv1a(text)+"|"+text.length}
 get(k:string):T|undefined{return this.m.get(k)}
 set(k:string,v:T):void{if(this.m.size>=this.max){const f=this.m.keys().next().value;if(f!==undefined)this.m.delete(f)}this.m.set(k,v)}
 get size():number{return this.m.size}}
