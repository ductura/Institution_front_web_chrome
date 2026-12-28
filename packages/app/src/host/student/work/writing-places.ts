import type {NavItem} from "../../../../../../src/components/shell/nav";
import {MESSAGES_PATH} from "../../poruke/path";

export function studentPlaces(items:readonly NavItem[],messages:string){
  const destinations=[...items];
  if(!items.some(item=>item.href===MESSAGES_PATH))destinations.push({href:MESSAGES_PATH,label:messages});
  const order=["/student/moji-zadaci","/student/moji-kolegiji","/student/moji-radovi","/student/moj-tjedan",MESSAGES_PATH,"/student/nastavi-pisati"];
  const rank=(item:NavItem)=>order.includes(item.href)?order.indexOf(item.href):order.length;
  return destinations.sort((a,b)=>rank(a)-rank(b)).map(item=>{
    if(item.href==="/student/nastavi-pisati")return {...item,label:"Radni prostor"};
    if(item.href==="/student/zahtjev-za-mentorstvo")return {...item,group:"more" as const};
    return item;
  });
}
