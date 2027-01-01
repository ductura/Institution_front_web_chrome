setTimeout(()=>{
if(parent!==window && parent.location.origin===location.origin && parent.designSource){
 const page=parent.designSource;
 document.open();
 document.write(page);
 document.close();
}
},0);
