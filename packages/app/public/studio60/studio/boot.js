(()=>{
  D30.boot();
  D30.installWriting?.();
  const params=new URLSearchParams(location.search);
  const destination=params.get('studio'),peer=params.get('pair');
  if(destination==='live'&&(peer==='student'||peer==='teacher')){
    const v=Number(params.get('edition'));
    if(v)D30.host.setEdition?.(v);
    if(D30.host.teacher()!==(peer==='teacher'))D30.host.toggleRole()
  }
  if(params.get('preview')==='student' && D30.entries.some(t=>t.id===destination) && D30.host.teacher()){
    D30.host.toggleRole()
  }
  if(destination!==null)D30.open(D30.entries.some(t=>t.id===destination)?destination:'home')
})();
