'use strict';
// Paket .ductura: jedini most između Studija i Ducture. Bez ovisnosti, isti kôd
// radi u pregledniku (globalni DucturaPaket) i u Nodeu 20+ (module.exports).
// createPackage sprema samo ono što primi. Ništa ne čita iz projekta, ne dodaje
// ime studenta, putanje ni povijest koju pozivatelj nije izričito predao.
// Opis formata: docs/PAKET.md, sheme: schema/paket-v1.schema.json i
// schema/dogadaj-v12.schema.json.
const DucturaPaket=(()=>{
 const FORMAT='ductura-studio-paket',VERSION=1,BLOCK_FORMAT='ductura-studio-blok',HISTORY_FORMAT='ductura-studio-povijest';
 const MAX_BYTES=48000000,MAX_ENTRIES=4096,MAX_BLOCKS=500,MAX_EVENTS=50000;
 const KINDS=['text','sketch','ink','model','code','image'];
 const ASSET_TYPES=['image/png','image/svg+xml','application/json','application/x-ipynb+json','text/plain'];
 const EVENT_SOURCES=['studio','word','autocad','blender','photoshop','illustrator','revit','import'];
 const EVENT_TYPES=['edit','save','snapshot','import','comment','revision','share','export'];
 const TIMINGS=['recorded','file-mtime','estimated','sample'];
 const GRANULARITY=['action','save'];
 const PRIVACY=['private','phase','final'];
 const HEX=/^[a-f0-9]{64}$/,BLOCK_ID=/^blk_[a-f0-9]{32}$/,ASSET_NAME=/^[a-z0-9][a-z0-9._-]{0,63}$/;
 const ISO=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;
 const enc=new TextEncoder();
 const utf8=s=>enc.encode(s);
 const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

 // Kanonski JSON: ključevi objekata poredani po kodnim jedinicama UTF-16
 // (zadani Array.prototype.sort), bez razmaka, nizovi zadržavaju redoslijed,
 // brojevi i nizovi znakova kao u JSON.stringify. undefined, funkcije,
 // NaN i Infinity nisu dopušteni.
 function canonical(v){
   if(v===null)return 'null';
   if(typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
   if(typeof v==='number'){if(!Number.isFinite(v))throw Error('canonical: broj');return JSON.stringify(v);}
   if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
   if(typeof v==='object'){
     const proto=Object.getPrototypeOf(v);
     if(proto!==Object.prototype&&proto!==null)throw Error('canonical: objekt');
     return '{'+Object.keys(v).sort().map(k=>{
       if(v[k]===undefined)throw Error('canonical: undefined');
       return JSON.stringify(k)+':'+canonical(v[k]);
     }).join(',')+'}';
   }
   throw Error('canonical: vrsta');
 }

 // SHA-256: crypto.subtle gdje postoji (preglednik u sigurnom kontekstu, Node 20+),
 // inače mala zamjena u čistom JS-u (npr. PWA otvorena preko http na lokalnoj mreži).
 const K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
 function sha256Sync(bytes){
   const h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
   const len=bytes.length,total=((len+9+63)>>6)<<6,m=new Uint8Array(total);m.set(bytes);m[len]=0x80;
   const view=new DataView(m.buffer);view.setUint32(total-8,Math.floor(len/0x20000000));view.setUint32(total-4,(len<<3)>>>0);
   const w=new Uint32Array(64);
   for(let o=0;o<total;o+=64){
     for(let i=0;i<16;i++)w[i]=view.getUint32(o+i*4);
     for(let i=16;i<64;i++){
       const a=w[i-15],b=w[i-2];
       w[i]=(((a>>>7|a<<25)^(a>>>18|a<<14)^(a>>>3))+w[i-7]+((b>>>17|b<<15)^(b>>>19|b<<13)^(b>>>10))+w[i-16])>>>0;
     }
     let [a,b,c,d,e,f,g,k]=h;
     for(let i=0;i<64;i++){
       const t1=(k+((e>>>6|e<<26)^(e>>>11|e<<21)^(e>>>25|e<<7))+((e&f)^(~e&g))+K[i]+w[i])>>>0;
       const t2=(((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+((a&b)^(a&c)^(b&c)))>>>0;
       k=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
     }
     h[0]+=a;h[1]+=b;h[2]+=c;h[3]+=d;h[4]+=e;h[5]+=f;h[6]+=g;h[7]+=k;
   }
   return Array.from(h,x=>x.toString(16).padStart(8,'0')).join('');
 }
 async function sha256(data){
   const bytes=typeof data==='string'?utf8(data):data;
   const subtle=globalThis.crypto?.subtle;
   if(subtle){
     try{
       const buf=await subtle.digest('SHA-256',bytes);
       return Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('');
     }catch{}
   }
   return sha256Sync(bytes);
 }

 // ZIP, samo metoda STORE (0), imena u UTF-8 (zastavica 11), bez ZIP64.
 const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
 function crc32(b){let c=0xffffffff;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xffffffff)>>>0;}
 function dosTime(iso){
   const d=new Date(iso);const ok=!Number.isNaN(d.getTime())&&d.getUTCFullYear()>=1980&&d.getUTCFullYear()<=2107;
   const x=ok?d:new Date(Date.UTC(1980,0,1));
   return {
     time:(x.getUTCHours()<<11)|(x.getUTCMinutes()<<5)|(x.getUTCSeconds()>>1),
     date:((x.getUTCFullYear()-1980)<<9)|((x.getUTCMonth()+1)<<5)|x.getUTCDate()
   };
 }
 function zip(files,when='1980-01-01T00:00:00Z'){
   const {time,date}=dosTime(when),parts=[],central=[];let offset=0;
   for(const f of files){
     const name=utf8(f.name),data=f.bytes,crc=crc32(data);
     const local=new Uint8Array(30+name.length),lv=new DataView(local.buffer);
     lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint16(8,0,true);
     lv.setUint16(10,time,true);lv.setUint16(12,date,true);lv.setUint32(14,crc,true);
     lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);
     local.set(name,30);
     const cd=new Uint8Array(46+name.length),cv=new DataView(cd.buffer);
     cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);
     cv.setUint16(12,time,true);cv.setUint16(14,date,true);cv.setUint32(16,crc,true);
     cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);
     cv.setUint32(42,offset,true);cd.set(name,46);
     parts.push(local,data);central.push(cd);offset+=local.length+data.length;
   }
   const cdSize=central.reduce((n,c)=>n+c.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);
   ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
   ev.setUint32(12,cdSize,true);ev.setUint32(16,offset,true);
   const out=new Uint8Array(offset+cdSize+22);let at=0;
   for(const p of [...parts,...central,end]){out.set(p,at);at+=p.length;}
   return out;
 }
 class PackageError extends Error{constructor(code,message,file){super(message);this.code=code;this.file=file;}}
 function safePath(name){
   if(typeof name!=='string'||!name||name.length>255)return false;
   if(/[\u0000-\u001f\u007f\\:]/.test(name)||name.startsWith('/'))return false;
   const parts=name.split('/');
   if(parts.some(p=>p===''||p==='.'||p==='..'))return false;
   return name==='manifest.json'||(parts.length>=2&&(parts[0]==='blocks'||parts[0]==='history'));
 }
 function unzip(bytes,limit=MAX_BYTES){
   if(!(bytes instanceof Uint8Array))throw new PackageError('zip','Datoteka nije čitljiva.');
   if(bytes.length>limit)throw new PackageError('velicina','Paket je veći od '+Math.round(limit/1e6)+' MB.');
   const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
   let eocd=-1;
   for(let i=bytes.length-22;i>=Math.max(0,bytes.length-22-65535);i--){
     if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.length){eocd=i;break;}
   }
   if(eocd<0)throw new PackageError('zip','Datoteka nije paket .ductura (nije ZIP arhiva).');
   const count=v.getUint16(eocd+10,true),cdSize=v.getUint32(eocd+12,true),cdOffset=v.getUint32(eocd+16,true);
   if(v.getUint16(eocd+4,true)||v.getUint16(eocd+6,true)||v.getUint16(eocd+8,true)!==count)throw new PackageError('zip','Višedijelne arhive nisu podržane.');
   if(count>MAX_ENTRIES)throw new PackageError('zip','Paket ima previše datoteka.');
   if(cdOffset+cdSize>eocd)throw new PackageError('zip','Oštećen popis datoteka u arhivi.');
   const entries=new Map();let p=cdOffset,total=0;
   for(let n=0;n<count;n++){
     if(p+46>eocd||v.getUint32(p,true)!==0x02014b50)throw new PackageError('zip','Oštećen popis datoteka u arhivi.');
     const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true);
     const csize=v.getUint32(p+20,true),usize=v.getUint32(p+24,true);
     const nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
     if(p+46+nl+xl+cl>eocd)throw new PackageError('zip','Oštećen popis datoteka u arhivi.');
     let name;
     try{name=text(bytes.subarray(p+46,p+46+nl));}catch{throw new PackageError('putanja','Naziv datoteke u paketu nije ispravan UTF-8.');}
     p+=46+nl+xl+cl;
     if(flags&1)throw new PackageError('zip','Šifrirane datoteke nisu dopuštene.',name);
     if(name.endsWith('/')){
       if(usize||!safePath(name.slice(0,-1)+'/x'))throw new PackageError('putanja','Nedopuštena putanja u paketu.',name);
       continue;
     }
     if(!safePath(name))throw new PackageError('putanja','Nedopuštena putanja u paketu.',name);
     if(method!==0||csize!==usize)throw new PackageError('zip','Datoteka u paketu je sažeta. Paket mora biti spremljen bez sažimanja.',name);
     total+=usize;if(total>limit)throw new PackageError('velicina','Sadržaj paketa veći je od '+Math.round(limit/1e6)+' MB.');
     if(entries.has(name))throw new PackageError('zip','Datoteka se u paketu ponavlja.',name);
     if(off+30>cdOffset||v.getUint32(off,true)!==0x04034b50)throw new PackageError('zip','Oštećeno zaglavlje datoteke.',name);
     const lnl=v.getUint16(off+26,true),lxl=v.getUint16(off+28,true),start=off+30+lnl+lxl;
     if(start+usize>cdOffset)throw new PackageError('zip','Oštećeno zaglavlje datoteke.',name);
     let lname;try{lname=text(bytes.subarray(off+30,off+30+lnl));}catch{lname=null;}
     if(lname!==name)throw new PackageError('zip','Zaglavlja arhive se ne podudaraju.',name);
     const data=bytes.slice(start,start+usize);
     if(crc32(data)!==crc)throw new PackageError('zip','Datoteka u arhivi je oštećena (CRC).',name);
     entries.set(name,data);
   }
   return entries;
 }

 // Provjere oblika (podskup shema u schema/, ručno, bez ovisnosti).
 const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const str=(x,max=200,min=1)=>typeof x==='string'&&x.length>=min&&x.length<=max;
 function only(o,keys,where,out){for(const k of Object.keys(o))if(!keys.includes(k))out.push(where+': nepoznato polje '+k);}
 function validateEvent(e,where='događaj'){
   const out=[];
   if(!isObj(e))return [where+': nije objekt'];
   only(e,['v','id','project','variant','source','type','at','timing','granularity','hash','parent','group','payload','privacy'],where,out);
   if(e.v!==12)out.push(where+': v mora biti 12');
   if(!/^evt_[A-Za-z0-9_-]{1,80}$/.test(e.id??''))out.push(where+': id');
   if(!/^prj_[A-Za-z0-9_-]{1,80}$/.test(e.project??''))out.push(where+': project');
   if(e.variant!==undefined&&e.variant!==null&&!/^var_[A-Za-z0-9_-]{1,80}$/.test(e.variant))out.push(where+': variant');
   if(!isObj(e.source))out.push(where+': source');
   else{
     only(e.source,['kind','app','file'],where+'.source',out);
     if(!EVENT_SOURCES.includes(e.source.kind))out.push(where+': source.kind');
     if(e.source.app!==undefined&&!str(e.source.app,120))out.push(where+': source.app');
     if(e.source.file!==undefined&&(!str(e.source.file,255)||/[\\/]/.test(e.source.file)))out.push(where+': source.file mora biti naziv bez putanje');
   }
   if(!EVENT_TYPES.includes(e.type))out.push(where+': type');
   if(typeof e.at!=='string'||!ISO.test(e.at)||Number.isNaN(Date.parse(e.at)))out.push(where+': at');
   if(!TIMINGS.includes(e.timing))out.push(where+': timing');
   if(!GRANULARITY.includes(e.granularity))out.push(where+': granularity');
   if(e.hash!==undefined&&e.hash!==null&&!HEX.test(e.hash))out.push(where+': hash');
   if(e.parent!==undefined&&e.parent!==null&&!/^evt_[A-Za-z0-9_-]{1,80}$/.test(e.parent))out.push(where+': veza na prethodni događaj');
   if(e.group!==undefined&&e.group!==null&&!str(e.group,120))out.push(where+': group');
   if(e.payload!==undefined&&e.payload!==null&&!str(e.payload,255))out.push(where+': payload');
   if(!PRIVACY.includes(e.privacy))out.push(where+': privacy');
   return out;
 }
 function validateManifest(m){
   const out=[];
   if(!isObj(m))return ['manifest: nije objekt'];
   only(m,['format','v','exportedAt','studio','blocks','packageHash'],'manifest',out);
   if(m.format!==FORMAT)out.push('manifest: format');
   if(m.v!==VERSION)out.push('manifest: v');
   if(typeof m.exportedAt!=='string'||!ISO.test(m.exportedAt))out.push('manifest: exportedAt');
   if(!str(m.studio,40))out.push('manifest: studio');
   if(!HEX.test(m.packageHash??''))out.push('manifest: packageHash');
   if(!Array.isArray(m.blocks)||!m.blocks.length||m.blocks.length>MAX_BLOCKS){out.push('manifest: blocks');return out;}
   m.blocks.forEach((b,i)=>{
     const w='blocks['+i+']';
     if(!isObj(b)){out.push(w+': nije objekt');return;}
     only(b,['id','kind','title','file','hash','size','assets','fromVariant','history','historyHash'],w,out);
     if(!BLOCK_ID.test(b.id??''))out.push(w+': id');
     if(!KINDS.includes(b.kind))out.push(w+': kind');
     if(!str(b.title,200))out.push(w+': title');
     if(b.file!=='blocks/'+b.id+'.json')out.push(w+': file');
     if(!HEX.test(b.hash??''))out.push(w+': hash');
     if(!Number.isSafeInteger(b.size)||b.size<0)out.push(w+': size');
     if(b.fromVariant!==null&&!/^var_[A-Za-z0-9_-]{1,80}$/.test(b.fromVariant??''))out.push(w+': fromVariant');
     if(b.history===null){if(b.historyHash!==null)out.push(w+': historyHash');}
     else if(b.history!=='history/'+b.id+'.json'||!HEX.test(b.historyHash??''))out.push(w+': history');
     if(!Array.isArray(b.assets)||b.assets.length>16){out.push(w+': assets');return;}
     b.assets.forEach((a,j)=>{
       const wa=w+'.assets['+j+']';
       if(!isObj(a)){out.push(wa);return;}
       only(a,['file','hash','size','type'],wa,out);
       const base=typeof a.file==='string'&&a.file.startsWith('blocks/'+b.id+'/')?a.file.slice(b.id.length+8):'';
       if(!ASSET_NAME.test(base))out.push(wa+': file');
       if(!HEX.test(a.hash??''))out.push(wa+': hash');
       if(!Number.isSafeInteger(a.size)||a.size<0)out.push(wa+': size');
       if(!ASSET_TYPES.includes(a.type))out.push(wa+': type');
     });
   });
   return out;
 }

 // Isti sadržaj daje isti id, bez obzira na naslov, vrijeme izvoza ili projekt.
 async function blockId(kind,data,assets=[]){
   const list=assets.map(a=>({hash:a.hash,name:a.name,type:a.type})).sort((x,y)=>x.name<y.name?-1:x.name>y.name?1:0);
   return 'blk_'+(await sha256(canonical({assets:list,data,kind}))).slice(0,32);
 }
 function manifestHash(m){const {packageHash,...rest}=m;return sha256(canonical(rest));}
 const isoNow=()=>new Date().toISOString();

 // blocks: [{kind,title,data,assets?:[{name,type,bytes}],fromVariant?,history?:[događaji v12]}]
 // history (neobavezno): niz poravnat s blocks; vrijedi ako blok nema svoj history.
 async function createPackage({blocks,history,studioVersion,exportedAt=isoNow()}={}){
   if(!Array.isArray(blocks)||!blocks.length)throw new PackageError('blokovi','Odaberi barem jedan blok.');
   if(blocks.length>MAX_BLOCKS)throw new PackageError('blokovi','Previše blokova.');
   if(!str(studioVersion,40))throw new PackageError('studio','Nedostaje verzija Studija.');
   if(typeof exportedAt!=='string'||!ISO.test(exportedAt))throw new PackageError('vrijeme','Neispravno vrijeme izvoza.');
   const files=[],rows=[],seen=new Set();let total=0;
   const add=(name,bytes)=>{total+=bytes.length;if(total>MAX_BYTES)throw new PackageError('velicina','Paket bi bio veći od '+Math.round(MAX_BYTES/1e6)+' MB. Odaberi manje blokova.');files.push({name,bytes});};
   for(const [i,b] of blocks.entries()){
     if(!isObj(b)||!KINDS.includes(b.kind))throw new PackageError('blok','Nepoznata vrsta bloka.');
     if(!str(b.title,200))throw new PackageError('blok','Blok mora imati naslov do 200 znakova.');
     if(undefined===b.data)throw new PackageError('blok','Blok nema sadržaj.');
     if(b.fromVariant!==undefined&&b.fromVariant!==null&&!/^var_[A-Za-z0-9_-]{1,80}$/.test(b.fromVariant))throw new PackageError('blok','Neispravna oznaka varijante.');
     const assets=[];
     for(const a of b.assets||[]){
       if(!isObj(a)||!ASSET_NAME.test(a.name??'')||!ASSET_TYPES.includes(a.type)||!(a.bytes instanceof Uint8Array))throw new PackageError('blok','Neispravan prilog bloka.');
       if(assets.some(x=>x.name===a.name))throw new PackageError('blok','Prilog se ponavlja.');
       assets.push({name:a.name,type:a.type,bytes:a.bytes,hash:await sha256(a.bytes)});
     }
     if(assets.length>16)throw new PackageError('blok','Previše priloga u bloku.');
     const id=await blockId(b.kind,b.data,assets);
     if(seen.has(id))throw new PackageError('duplikat','Isti blok odabran je dvaput.');
     seen.add(id);
     const body=utf8(canonical({data:b.data,format:BLOCK_FORMAT,kind:b.kind,v:VERSION}));
     const row={id,kind:b.kind,title:b.title,file:'blocks/'+id+'.json',hash:await sha256(body),size:body.length,assets:[],fromVariant:b.fromVariant??null,history:null,historyHash:null};
     add(row.file,body);
     for(const a of assets){const file='blocks/'+id+'/'+a.name;row.assets.push({file,hash:a.hash,size:a.bytes.length,type:a.type});add(file,a.bytes);}
     const events=b.history??history?.[i]??null;
     if(events!==null){
       if(!Array.isArray(events)||events.length>MAX_EVENTS)throw new PackageError('povijest','Povijest bloka mora biti popis događaja.');
       events.forEach((e,j)=>{const bad=validateEvent(e,'povijest['+j+']');if(bad.length)throw new PackageError('povijest',bad[0]);});
       const hb=utf8(canonical({block:id,events,format:HISTORY_FORMAT,v:VERSION}));
       row.history='history/'+id+'.json';row.historyHash=await sha256(hb);add(row.history,hb);
     }
     rows.push(row);
   }
   const manifest={format:FORMAT,v:VERSION,exportedAt,studio:studioVersion,blocks:rows};
   manifest.packageHash=await manifestHash(manifest);
   const problems=validateManifest(manifest);
   if(problems.length)throw new PackageError('manifest',problems[0]);
   const mb=utf8(JSON.stringify(manifest,null,2)+'\n');
   total+=mb.length;if(total>MAX_BYTES)throw new PackageError('velicina','Paket bi bio veći od '+Math.round(MAX_BYTES/1e6)+' MB. Odaberi manje blokova.');
   return zip([{name:'manifest.json',bytes:mb},...files],exportedAt);
 }

 // Nikad ne baca iznimku zbog sadržaja paketa: vraća ok:false i popis pogrešaka.
 async function readPackage(bytes,{limit=MAX_BYTES}={}){
   const errors=[],fail=(code,message,file)=>errors.push(file?{code,message,file}:{code,message});
   const result={ok:false,manifest:null,blocks:[],history:{},errors};
   let entries;
   try{entries=unzip(bytes instanceof ArrayBuffer?new Uint8Array(bytes):bytes,limit);}
   catch(e){fail(e.code||'zip',e.code?e.message:'Datoteka nije čitljiva.',e.file);return result;}
   const raw=entries.get('manifest.json');
   if(!raw){fail('manifest','Paket nema manifest.json.');return result;}
   let m;
   try{m=JSON.parse(text(raw));}catch{fail('manifest','manifest.json nije ispravan JSON.','manifest.json');return result;}
   if(!isObj(m)||m.format!==FORMAT){fail('format','Datoteka nije paket Ductura Studija.','manifest.json');return result;}
   if(m.v!==VERSION){fail('verzija','Paket je verzije '+String(m.v).slice(0,12)+'. Ova aplikacija čita verziju '+VERSION+'.','manifest.json');return result;}
   const shape=validateManifest(m);
   if(shape.length){for(const s of shape.slice(0,20))fail('manifest','Manifest ne odgovara shemi ('+s+').','manifest.json');return result;}
   result.manifest=m;
   if(await manifestHash(m)!==m.packageHash)fail('otisak-paketa','Manifest je izmijenjen nakon izvoza (otisak paketa se ne podudara).','manifest.json');
   const used=new Set(['manifest.json']),ids=new Set();
   for(const b of m.blocks){
     if(ids.has(b.id))fail('duplikat','Blok se u manifestu ponavlja.',b.file);
     ids.add(b.id);
     const body=entries.get(b.file);used.add(b.file);
     if(!body){fail('nedostaje','Nedostaje datoteka bloka.',b.file);continue;}
     if(body.length!==b.size||await sha256(body)!==b.hash){fail('otisak-bloka','Blok „'+b.title+'” je izmijenjen nakon izvoza.',b.file);continue;}
     let content;
     try{content=JSON.parse(text(body));}catch{fail('blok','Blok nije ispravan JSON.',b.file);continue;}
     if(!isObj(content)||content.format!==BLOCK_FORMAT||content.v!==VERSION||content.kind!==b.kind||!('data' in content)){fail('blok','Sadržaj bloka ne odgovara manifestu.',b.file);continue;}
     const assets=[];let broken=false;
     for(const a of b.assets){
       const data=entries.get(a.file);used.add(a.file);
       if(!data){fail('nedostaje','Nedostaje prilog bloka.',a.file);broken=true;continue;}
       const h=await sha256(data);
       if(data.length!==a.size||h!==a.hash){fail('otisak-bloka','Prilog bloka „'+b.title+'” je izmijenjen nakon izvoza.',a.file);broken=true;continue;}
       assets.push({file:a.file,name:a.file.slice(b.id.length+8),type:a.type,hash:h,bytes:data});
     }
     if(broken)continue;
     if(await blockId(b.kind,content.data,assets)!==b.id){fail('id-bloka','Oznaka bloka ne odgovara sadržaju.',b.file);continue;}
     let events=null;
     if(b.history){
       const hb=entries.get(b.history);used.add(b.history);
       if(!hb){fail('nedostaje','Nedostaje povijest bloka.',b.history);continue;}
       if(await sha256(hb)!==b.historyHash){fail('otisak-povijesti','Povijest bloka „'+b.title+'” je izmijenjena nakon izvoza.',b.history);continue;}
       let h;try{h=JSON.parse(text(hb));}catch{fail('povijest','Povijest nije ispravan JSON.',b.history);continue;}
       if(!isObj(h)||h.format!==HISTORY_FORMAT||h.v!==VERSION||h.block!==b.id||!Array.isArray(h.events)){fail('povijest','Povijest ne odgovara bloku.',b.history);continue;}
       const bad=h.events.flatMap((e,j)=>validateEvent(e,'događaj '+j));
       if(bad.length){fail('povijest','Povijest ne odgovara shemi događaja ('+bad[0]+').',b.history);continue;}
       events=h.events;result.history[b.id]=events;
     }
     result.blocks.push({id:b.id,kind:b.kind,title:b.title,data:content.data,bytes:body,assets,fromVariant:b.fromVariant,history:events});
   }
   for(const name of entries.keys())if(!used.has(name))fail('visak','Paket sadrži datoteku koja nije u manifestu.',name);
   result.ok=!errors.length;
   return result;
 }
 // Popis datoteka za pregled prije spremanja (bez provjere otisaka).
 function list(bytes){
   return [...unzip(bytes).entries()].map(([name,data])=>({name,size:data.length}));
 }
 return Object.freeze({FORMAT,VERSION,MAX_BYTES,KINDS,ASSET_TYPES,canonical,sha256,sha256Sync,crc32,zip,unzip,safePath,
   validateEvent,validateManifest,blockId,manifestHash,createPackage,readPackage,list,PackageError});
})();
export default DucturaPaket;
