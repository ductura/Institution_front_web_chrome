import {profileStudyPlugin} from './profile-plugin.mjs'
// Run from a WEB checkout with its locked dependencies installed. No Next server or account required.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { copiedFrontAliases } from '../../src/components/vitest.alias.ts'

const app = fileURLToPath(new URL('../../packages/app/', import.meta.url))
const req = createRequire(app + 'package.json')
const { build } = await import(pathToFileURL(req.resolve('vite', {paths:[req.resolve('vitest')]})).href)
const outDir = resolve(process.argv[2] || 'dist/web124')
const git = (...args) => execFileSync('git', args, {cwd:app, encoding:'utf8'}).trim()
const sha = process.env.WEB_SHA || git('rev-parse', 'HEAD')
const branch = process.env.WEB_BRANCH || git('branch','--show-current') || 'detached'
if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Expected a full WEB commit SHA')
mkdirSync(outDir, {recursive:true})
if (readdirSync(outDir).length) throw new Error('Choose an empty output directory')

// Replace only the isolated preview transport. Unknown calls fail closed, including mutations.
const modules = {
  'next/navigation': `
    export const useRouter = () => ({push: path => window.studioRoute(path), replace: path => window.studioRoute(path)})
    export const usePathname = () => "/student/moji-zadaci"
    export const useSearchParams = () => new URLSearchParams(location.search)
    export const useParams = () => ({})
  `,
  'studio-api': `
    export const createApi = () => (...args) => window.studioCall(...args)
    export const SESSION_PATH = '/api/v1/me'
    export const responseMatches = () => false
    const denied = {content:{"application/json":{schema:false}}}
    export const RESPONSES = new Map([["submission.submit-fourth.post",{200:denied}],["submission.submit.post",{409:denied}]])
    export const cookieTransport = async () => new Response(null,{status:404})
    export const followLogoutNatively = () => false
    export const SERVER_PREFIX = '/api/v1/'
    export const browserTransport = async () => new Response(null,{status:404})
    export const downloadOwnData = async () => ({ok:false,status:404})
    export const signInHref = () => "/aplikacija/prijava"
    export const readSession = async () => ({kind:"signedOut"})
    export const errorBody = () => null
    export const migrationFilePath = () => null
    export const leaveFor = path => window.studioRoute(path)
    export const goToSignIn = () => leaveFor(signInHref())
    export const signOut = async () => false
    export const signOutAll = signOut
    export const accountsOf = () => ["student"]
  `,
  '../skica/use-skice': `
    import {useState} from 'react'
    export function useSkice() {
      const [items,set] = useState(()=>new URLSearchParams(location.search).get('state')==='empty'?[]:
        Array.from({length:10},(_,i)=>({
          id:'1c2d3e4f-5a6b-4c7d-8e9f-'+String(201+i).padStart(12,'0'),
          title:'Skica '+(i+1),updatedAt:Date.now()-i*86400000,words:3,
          blocks:[{kind:'p',text:'Bilješke za rad.'}]
        })))
      return {items,problem:null,rename:async (draft,title)=>{
        set(rows=>rows.map(row=>row.id===draft.id?{...row,title,updatedAt:Date.now()}:row));return null
      },remove:async id=>{set(rows=>rows.filter(row=>row.id!==id));return true}}
    }
  `,
  '../read/paper': `
    export const paperReader = () => ({
      text: async () => ({blocks:[
        {kind:"h",text:"Uvod"},
        {kind:"p",text:"Lokalni mediji tijekom kampanje češće prenose izjave nego što ih provjeravaju."},
        {kind:"h",text:"Usporedba izvora"},
        {kind:"p",text:"Usporedba dvaju lokalnih medija pokazuje kako izbor izvora utječe na prikaz iste teme."}
      ],language:"hr",short:true}),
      comments: async () => [{
        id:"thread-1",anchor:{quote:"češće prenose izjave"},state:"open",mandatory:true,
        comments:[{id:"note-1",role:"teacher",body:"Potkrijepi tvrdnju primjerima iz oba medija.",createdWindow:new Date().toISOString()}]
      }], cover: async () => null
    })
  `,
}
await build({
  root:app, base:'./', configFile:false, publicDir:false,
  resolve:{alias:copiedFrontAliases, dedupe:['react','react-dom']},
  mode:'production', define:{'process.env.NODE_ENV':'"production"'},
  plugins:[profileStudyPlugin(),{
    name:'studio-fixtures', enforce:'pre',
    resolveId(id) {
      if (/\/client\/api(?:\.ts)?$/.test(id)) return '\0studio-api'
      if (Object.hasOwn(modules,id)) return '\0'+id
    },
    load(id) { if (id.endsWith('/src/client/api.ts')) return modules['studio-api']; if (id.startsWith('\0')) return modules[id.slice(1)] },
  }],
  build:{
    outDir, emptyOutDir:false, cssCodeSplit:false, reportCompressedSize:false,
    rolldownOptions:{input:fileURLToPath(new URL('./pilot124.tsx',import.meta.url)),
      output:{entryFileNames:'pilot.js',chunkFileNames:'assets/[name]-[hash].js'}},
  },
})
const css = readdirSync(resolve(outDir,'assets')).find(name => name.endsWith('.css'))
if (!css) throw new Error('Missing WEB styles')
writeFileSync(resolve(outDir,'index.html'), `<!doctype html>
<html lang="hr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src blob:; img-src 'self' data: blob:; font-src 'self' data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Moji zadaci · Ductura</title><link rel="stylesheet" href="./assets/${css}"></head>
<body><div id="root"></div><script type="module" src="./pilot.js"></script></body></html>`)
writeFileSync(resolve(outDir,'version.json'), JSON.stringify({sha,branch,states:['ready','empty','loading','error','long','noMentor','stopped']})+'\n')
