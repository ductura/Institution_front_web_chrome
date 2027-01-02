import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
export function verifyDesignInventory(routes, catalog=read('screens.json'), registry=read('design-rules.json')){
  const names=Object.keys(catalog);
  const known=new Set(routes);
  assert.equal(known.size,routes.length,'Duplicate WEB routes');
  assert.deepEqual(routes.filter(r=>!Object.hasOwn(catalog,r)),[],'Missing from screens.json');
  assert.deepEqual(names.filter(r=>!known.has(r)),[],'Missing from WEB');
  const roles=new Set(['student','teacher','admin','operator','engineer','appadmin','public']);
  const inherited=[];
  for(const [path,[title,allowed]] of Object.entries(catalog)){
    assert.ok(title.trim()&&Array.isArray(allowed)&&allowed.every(r=>roles.has(r)),path);
    if(!allowed.length)inherited.push(path);
  }
  const defaults=registry.phases['2.1'].globalDefaults;
  assert.equal(defaults.scope,'all-routes-all-roles');
  assert.equal(defaults.priority,'explicit-user-choice-first');
  assert.deepEqual(defaults.values,{
    color:'Ductura · plava',font:'Ductura',icons:'Dvobojne',gap:'Zadani',density:'Zadana'
  },'Global defaults must match the approved Moji zadaci baseline');
  const ids=Object.values(registry.phases).flatMap(p=>p.rules);
  assert.equal(new Set(ids).size,ids.length,'Duplicate rule assignment');
  for(let n=1;n<=83;n++)assert.ok(ids.includes('G'+String(n).padStart(2,'0')),'Missing rule '+n);
  console.log('Design inventory',names.length,'routes,',ids.length,'rule assignments. Inherited role lists:',inherited);
  return defaults.values;
}
