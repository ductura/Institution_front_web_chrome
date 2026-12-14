function lineArt(className){
 let waves='';
 for(let i=0;i<34;i++){
  const t=i/33;
  waves+='<path d="M-10 '+(142+t*10)+'C85 '+(112+t*77)+' 135 '+(25+t*99)+' 224 '+(61+t*39)+'S350 '+(14+t*144)+' 434 '+(-32+t*120)+'" />';
 }
 const bird=(x,y,k,r)=>'<g transform="translate('+x+' '+y+') rotate('+r+') scale('+k+')"><path d="M-25 -9 Q-9 -10 0 1 Q9 -10 25 -11 Q9 -6 0 6 Q-9 -5 -25 -9Z"/></g>';
 return '<svg class="'+className+'" data-work-ornament aria-hidden="true" viewBox="0 0 405 165" preserveAspectRatio="xMaxYMin slice"><defs><linearGradient id="tint"><stop stop-color="currentColor" stop-opacity="0"/><stop offset=".47" stop-color="currentColor" stop-opacity=".48"/><stop offset="1" stop-color="currentColor" stop-opacity=".96"/></linearGradient></defs><g stroke="url(#tint)" stroke-width=".67" fill="none">'+waves+'</g><g fill="currentColor">'+bird(295,48,.65,-15)+bird(258,30,.43,4)+bird(316,19,.32,-4)+'</g></svg>';
}
