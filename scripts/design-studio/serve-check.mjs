// Local, read-only static server for the Playwright CI container.
import {createServer} from 'node:http';
import {realpathSync,createReadStream,statSync} from 'node:fs';
import {extname,resolve,sep} from 'node:path';
const root=realpathSync('design-output');
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',
 png:'image/png',svg:'image/svg+xml',webp:'image/webp',ttf:'font/ttf',woff:'font/woff',woff2:'font/woff2',txt:'text/plain'};
createServer((req,res)=>{
 if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=realpathSync(resolve(root,path==='/'?'index.html':'.'+path));
  if(!file.startsWith(root+sep)||!statSync(file).isFile())return res.writeHead(404).end();
  res.setHeader('Content-Type',types[extname(file).slice(1)]||'application/octet-stream');
  if(req.method==='HEAD')return res.end();
  const stream=createReadStream(file);
  res.on('close',()=>stream.destroy());
  stream.on('error',err=>res.destroy(err)).pipe(res);
 }catch{return res.writeHead(404).end()}
}).listen(4261,'127.0.0.1',()=>console.log('Serving Design Live on loopback port 4261'));
