(()=>{
const refs=[{id:'ref1',who:'Verba, Sidney i Nie, Norman H.',year:'1972',name:'Participation in America: Political Democracy and Social Equality'},{id:'ref2',who:'van Deth, Jan W.',year:'2014',name:'A conceptual map of political participation'}];
D30.host={
 scope:()=>'m.v'+version,teacher:()=>role==='teacher',editor:()=>document.getElementById('paper'),canWrite:()=>false,typing:()=>false,
 goToWord(id){if(!block(id))return false;this.jump({id});return true},
 setEdition(n){if(n>=1&&n<=latest())openVersion(n)},
 contextBlock(){const s=getSelection(),el=s?.anchorNode,n=(el?.nodeType===1?el:el?.parentElement)?.closest('#paper [data-text]')||document.querySelector('#paper [data-text="'+activeBlock()+'"]');if(!n)return null;return {node:n,active:n,id:n.dataset.text,container:document.getElementById('paper')}},

 read(){
  const secs=chapters.map((ch,index)=>({id:ch.id,depth:0,title:ch.title,blocks:ch.blocks.filter(([id])=>content(id,version)).map(([id])=>({id,chapter:ch.id,heading:ch.title,text:content(id,version),caption:'',kind:'p'}))}));
  return {host:'mentor',history:dates.slice(0,version).map((when,i)=>({version:'V'+(i+1),title,when})),rules:[],key:'m.v'+version,teacher:role==='teacher',canEdit:false,frozen:true,demo:true,version:'V'+version,title,author:student,mentor:teacher,chapters:secs,blocks:secs.flatMap(ch=>ch.blocks),sources:refs,workTitles:[title]}
 },
 prepare(){
  const s=getSelection(),el=s?.anchorNode,n=(el?.nodeType===1?el:el?.parentElement)?.closest('#paper [data-block]');
  let offset=0;if(n&&s?.rangeCount){const r=document.createRange();r.selectNodeContents(n);r.setEnd(s.getRangeAt(0).startContainer,s.getRangeAt(0).startOffset);offset=r.toString().length}
  const cod=n?.dataset.block||(mode==='compare'?compId:mode==='replay'?replayId:activeBlock());
  const a={id:cod,quote:n?s.toString():'',offset};stop();hidePanel();hideSelection();return a
 },
 jump(b){setMode('read',{id:b.id});hidePanel();requestAnimationFrame(()=>jumpBlock(b.id))},
 toggleRole(){switchRole()},
 replace(){return false},reorder(){return false},resume(){return false}
};
})();
