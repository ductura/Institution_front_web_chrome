// Only the reviewed archive may provide executable code. No archive bytes leave this tab.
export async function openPackage(file){
 if(file.size>32*1024*1024)throw Error('Paket je prevelik.');
 const buffer=await file.arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!=='74f4becdbfaa5ef7f5cc54ff309e8307a6ae0a4b9e1b52912ab453047026b46f')
  throw Error('Odaberi izvorni Ductura-Design-Live-v153.zip bez izmjena.');
 const view=new DataView(buffer),u16=n=>view.getUint16(n,true),u32=n=>view.getUint32(n,true);
 const files=new Map(),end=buffer.byteLength-22;
 let pos=u32(end+16);
 for(let i=0;i<u16(end+10);i++){
  const name=new TextDecoder().decode(buffer.slice(pos+46,pos+46+u16(pos+28)));
  const at=u32(pos+42),start=at+30+u16(at+26)+u16(at+28);
  files.set(name,new Blob([buffer.slice(start,start+u32(pos+20))]));
  pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
 }
 const unpack=path=>new Response(files.get('public/'+path).stream().pipeThrough(new DecompressionStream('deflate-raw')));
 const html=await unpack('view.html').text();
 const paths=[...new Set(Array.from(html.matchAll(/(?:src|href)="\/([\w.-]+\.(?:css|js))/g),m=>m[1]))];
 const assets=new Map(await Promise.all(paths.map(async path=>{
  const type=path.endsWith('.css')?'text/css':'text/javascript';
  return [path,URL.createObjectURL(new Blob([await unpack(path).blob()],{type}))];
 })));
 const source=html.replace(/((?:src|href)=")\/([\w.-]+\.(?:css|js))[^"]*"/g,(_,prefix,path)=>prefix+assets.get(path)+'"')
  .replace("script-src 'self' blob:","script-src 'self' blob:; style-src 'self' blob: 'unsafe-inline'")
  .replace('data-gallery="true"','data-gallery="false"');
 return {source,dispose:()=>assets.forEach(url=>URL.revokeObjectURL(url))};
}
