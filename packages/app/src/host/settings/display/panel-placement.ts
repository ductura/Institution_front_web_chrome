type Point={x:number;y:number};
type Box=Point&{w:number;h:number};

// Preserve the user's anchor. Only move a sheet that actually covers a selection.
export function placePanel(anchor:Point,w:number,h:number,targets:Box[],width:number,height:number){
  const right=Math.max(8,width-w-8),bottom=Math.max(8,height-h-8);
  const x=Math.max(8,Math.min(right,anchor.x)),y=Math.max(8,Math.min(bottom,anchor.y));
  const area=(p:Point)=>targets.reduce((sum,t)=>sum+
    Math.max(0,Math.min(p.x+w,t.x+t.w+6)-Math.max(p.x,t.x-6))*
    Math.max(0,Math.min(p.y+h,t.y+t.h+6)-Math.max(p.y,t.y-6)),0);
  const preferred={x,y};
  if(!area(preferred))return preferred;
  const candidates=[{x:8,y},{x:right,y},{x,y:8},{x,y:bottom},
    {x:8,y:8},{x:right,y:8},{x:8,y:bottom},{x:right,y:bottom}];
  const distance=(p:Point)=>Math.hypot(p.x-x,p.y-y);
  return candidates.reduce((best,p)=>{
    const difference=area(p)-area(best);
    return difference<0||(!difference&&distance(p)<distance(best))?p:best;
  },preferred);
}
