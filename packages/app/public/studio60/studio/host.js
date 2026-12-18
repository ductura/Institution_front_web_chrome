(()=>{
D30.host={
 scope:()=>'m.v'+version,teacher:()=>role==='teacher',editor:()=>document.getElementById('paper'),canWrite:()=>false,typing:()=>false,
 goToWord(id){if(!block(id))return false;this.jump({id});return true},
 setEdition(n){if(n>=1&&n<=latest())openVersion(n)},
 contextBlock(){const s=getSelection(),el=s?.anchorNode,n=(el?.nodeType===1?el:el?.parentElement)?.closest('#paper [data-text]')||document.querySelector('#paper [data-text="'+activeBlock()+'"]');if(!n)return null;return {node:n,active:n,id:n.dataset.text,container:document.getElementById('paper')}},

 read(){
  return D30.mentorModel({
   key:this.scope(),title,teacher:this.teacher(),demo:true,version:'V'+version,author:student,mentor:teacher,
   history:dates.slice(0,version).map((when,i)=>({version:'V'+(i+1),title,when})),
   chapters:chapters.map(ch=>({id:ch.id,title:ch.title,
    blocks:ch.blocks.map(([id])=>({id,text:content(id,version)})).filter(b=>b.text)})),
   sources:D30.reviewReferences
  });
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
