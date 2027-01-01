import type {NavItem} from "../../../../../../src/components/shell/nav";
import {MESSAGES_PATH} from "../../poruke/path";

export function studentPlaces(items:readonly NavItem[],messages:string){
  const destinations=[...items];
  if(!items.some(item=>MESSAGES_PATH === item.href))destinations.push({href:MESSAGES_PATH,label:messages});
  // The order of the bar in Design Studio 2.0.
  const order=["/student/nastavi-pisati","/student/moji-zadaci","/student/moj-tjedan","/student/moji-kolegiji","/student/moji-radovi",MESSAGES_PATH];
  const rank=(item:NavItem)=>order.includes(item.href)?order.indexOf(item.href):order.length;
  return destinations.sort((a,b)=>rank(a)-rank(b)).map(item=>{
    if("/student/nastavi-pisati" === item.href)return {...item,label:"Radni prostor"};
    if("/student/zahtjev-za-mentorstvo" === item.href)return {...item,group:"more" as const};
    return item;
  });
}
