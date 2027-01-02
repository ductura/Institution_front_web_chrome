// Run from a checked-out design/live with authenticated gh. No mutations without --draft.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {rules} from './rules4.js';
const args=process.argv.slice(2),pkg=JSON.parse(readFileSync(args[0],'utf8'));
const repo='ductura/Institution_front_web_chrome',path='scripts/design-studio/rules4.js';
const run=(bin,...args)=>execFileSync(bin,args,{encoding:'utf8'}).trim();
const git=(...args)=>run('git',...args);
const draft=args.includes('--draft'),revert=args.includes('--revert');
assert.equal(pkg.format,'ductura.design.4');
assert.match(pkg.revision,/^[a-f0-9]{40}$/);
const base=git('rev-parse','HEAD');
const verify=rows=>{
 assert.equal(rows.length,4);
 for(const row of rows){
  assert.equal(Object.getPrototypeOf(row),Object.prototype);
  for(const [id,v] of Object.entries(row)){
   assert.ok(String(+id)===id&&Number.isInteger(+id)&&+id>=0&&+id<250);
   assert.ok(typeof v==='string'&&v.length<160);
  }
 }
};
verify(pkg.rows);
const next=rules.map((r,n)=>({...r,...pkg.rows[n]}));
if(revert){
 const original=git('show',pkg.revision+':'+path);
 const old=JSON.parse(original.split('export const rules=')[1].trim().replace(/;$/,''));
 verify(old);
 pkg.rows.forEach((row,n)=>{for(const id of Object.keys(row)){
  assert.equal(rules[n][id],row[id],'Postavka je naknadno promijenjena.');
  if(id in old[n])next[n][id]=old[n][id];else delete next[n][id];
 }});
}else assert.equal(base,pkg.revision,'Osvježi paket na najnovijem design/live.');
assert.notDeepEqual(next,rules,'Nema razlike.');
const code='// Reviewed design defaults by scope. Generated from a Studio package.\nexport const rules='+JSON.stringify(next,null,2)+';\n';
const title='Design Live · '+(revert?'Povratak':'Globalni izgled')+' · '+Object.values(pkg.rows).reduce((a,b)=>a+Object.keys(b).length,0)+' odabira';
if(!draft){console.log(title);console.log(code);process.exit(0)}
assert.equal(run('gh','api','repos/'+repo+'/commits/design/live','--jq','.sha'),base);
assert.equal(git('status','--porcelain','--',path),'');
const dir=mkdtempSync(join(tmpdir(),'ductura-')),branch='design/odabiri-'+Date.now();
try{
 git('worktree','add','--detach',dir,base);
 writeFileSync(join(dir,path),code);
 git('-C',dir,'add',path);git('-C',dir,'commit','-m',title);
 const remote=git('remote','get-url','--push','origin');
 assert.match(remote,/^(https:\/\/github.com\/|git@github.com:)ductura\/Institution_front_web_chrome(\.git)?$/i);
 git('-C',dir,'push','origin','HEAD:refs/heads/'+branch);
 console.log(run('gh','pr','create','--repo',repo,'--draft','--base','design/live','--head',branch,'--title',title,'--body','Vizualna usporedba na tri uređaja prilaže se u GitHub Actions (design-review). Bez promjene produkcije. Polazište '+base));
}finally{
 try{git('worktree','remove','--force',dir)}finally{rmSync(dir,{recursive:true,force:true})}
}
