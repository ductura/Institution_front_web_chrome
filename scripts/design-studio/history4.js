const key='ductura.work4';
export function readWork(){
 try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}
}
export function writeWork(change){
 try{localStorage.setItem(key,JSON.stringify({...readWork(),...change}));return true}
 catch{document.dispatchEvent(new CustomEvent('live-note',{detail:'Nema mjesta za spremanje radne sesije.'}));return false}
}
const copy=rows=>rows.map(row=>({...row}));
export function timeline(rows){
 const {log=[],cursor=0}=readWork();
 const current=copy(rows),history=[{rows:copy(current)}];
 function replay(item,forward){
  for(const [n,id,before,after] of item.changes){
   const v=forward?after:before;
   if(v==null)delete current[n][id];else current[n][id]=v;
  }
 }
 for(let i=cursor-1;i>=0;i--)replay(log[i],false);
 history[0].rows=copy(current);
 for(const item of log){replay(item,true);history.push({...item,rows:copy(current)})}
 return {history,cursor};
}
export function record(before,after){
 if(!before)return;
 const changes=[];
 after.forEach((row,n)=>{
  for(const id of new Set([...Object.keys(before[n]),...Object.keys(row)]))
   if(row[id]!==before[n][id])changes.push([n,+id,before[n][id]??null,row[id]??null]);
 });
 if(!changes.length)return;
 const state=readWork(),log=(state.log||[]).slice(0,state.cursor||0);
 log.push({changes,time:Date.now(),path:document.getElementById('route').value,role:document.getElementById('role').value});
 writeWork({log,cursor:log.length});
}
