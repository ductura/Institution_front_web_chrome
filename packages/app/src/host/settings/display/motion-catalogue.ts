import { trajectoryFrames, sequences, type Sequence } from "./motion-sequences";
// Each recipe describes the first pose for an entrance, or the peak of a feedback pulse.
// Values are pixels, scale, degrees and opacity. Motion always returns to the real layout.
type Recipe = [string, number, number, number, number, number];
type Group = { title: string; sample: string; duration: number; enter: boolean; effects: Recipe[] };
const classic = {
  page: { title: "Stranice", sample: "Moji zadaci", duration: 440, enter: true, effects: [
    ["Iz tame",0,0,1,0,0],["Svitanje",0,9,1,0,0],["Spuštanje",0,-14,1,0,.2],
    ["Slijeva",-24,0,1,0,.1],["Zdesna",24,0,1,0,.1],["U daljini",0,0,.965,0,.15],
    ["Približavanje",0,0,1.025,0,0],["List papira",-12,9,.99,-.6,.15],
    ["Horizont",18,6,.985,0,.25],["Val",0,23,.98,0,.3],["Mirno",0,4,1,0,.55],["Otklon",12,-8,.995,.5,.3]
  ] },
  dialog: { title: "Dijalozi", sample: "Novi zadatak", duration: 360, enter: true, effects: [
    ["Iz središta",0,0,.82,0,0],["Prvi plan",0,0,1.08,0,.15],["S dna",0,38,1,0,.3],
    ["S vrha",0,-32,1,0,.2],["Lijevi rub",-36,0,.98,0,.1],["Desni rub",36,0,.98,0,.1],
    ["Kartica",-9,20,.96,-3,.2],["Okret",8,15,.93,4,.2],["Lagana izmaglica",0,0,1,0,.22],
    ["Iskorak",0,13,.9,0,.5],["Okomito",0,-16,1.04,0,.35],["U ravnini",0,6,.99,0,.6]
  ] },
  hover: { title: "Prelazak mišem", sample: "Pojedinosti", duration: 330, enter: false, effects: [
    ["Podizanje",0,-3,1,0,1],["Udah",0,0,1.045,0,1],["Udaljavanje",0,0,.96,0,1],
    ["Pomak",4,0,1,0,1],["Povlačenje",-4,0,1,0,1],["Naklon",0,0,1,2.4,1],
    ["Suprotni naklon",0,0,1,-2.4,1],["Plutanje",0,-5,1.03,0,1],["Treptaj",0,0,1,0,.65],
    ["Luk",3,-2,1.02,1.5,1],["Jedro",-3,-2,1.02,-1.5,1],["Uton",0,2,.98,0,.9],
    ["Odsjaj",0,-1,1,0,.73],["Pozdrav",0,-2,1.015,-3,1],["Tiho",0,-1,1.012,0,1]
  ] },
  press: { title: "Klik i dodir", sample: "Nastavi pisati", duration: 210, enter: false, effects: [
    ["Pritisak",0,0,.94,0,1],["Duboki klik",0,2,.9,0,.88],["Impuls",0,0,1.055,0,1],
    ["Opruga",0,3,.97,0,1],["Skok",0,-4,1.02,0,1],["Pomak naprijed",5,0,.98,0,1],
    ["Prekidač",-2,0,.96,-1,1],["Odziv",0,1,1,0,.72],["Otisak",0,0,.98,0,.85],["Kvačica",1,2,.96,2,1]
  ] },
  menu: { title: "Izbornici", sample: "Poredaj po roku", duration: 280, enter: true, effects: [
    ["Otklapanje",0,-9,.95,0,.3],["Rast",0,0,.88,0,.25],["Podizanje izbornika",0,16,.99,0,.2],
    ["Odmak",-15,0,1,0,.35],["Primicanje",15,0,1,0,.35],["Lepeza",-5,-6,.92,-4,.1],
    ["Njihalo",5,-9,.97,3,.3],["Spust",0,-20,1,0,.5],["Sloj",0,0,1.04,0,.05],["Meko",0,3,1,0,.4]
  ] },
  content: { title: "Sadržaj i kartice", sample: "Plan rada", duration: 410, enter: true, effects: [
    ["Pojavljivanje",0,0,1,0,.1],["Dolazak",0,18,1,0,0],["S vrha kartice",0,-10,1,0,.45],
    ["Udesno",-18,0,1,0,.18],["Ulijevo",18,0,1,0,.18],["Slaganje",0,8,.95,0,.15],
    ["Razmotavanje",0,0,.92,0,.5],["Stranica",-9,4,1,-1,.4],["U fokusu",0,5,1.03,0,.25],["Lagani ulaz",0,5,1,0,.5]
  ] },
  tabs: { title: "Kartice i filtri", sample: "Za predaju", duration: 240, enter: false, effects: [
    ["Isticanje",0,0,1.06,0,1],["Označavanje",0,0,.95,0,.8],["Gore",0,-3,1.03,0,1],["Dolje",0,3,1,0,.95],
    ["Klizanje",3,0,1.02,0,1],["Povratak",-3,0,1.02,0,1],["Dah",0,0,1,0,.58],["Zamah",1,-2,1.02,2,1]
  ] },
  status: { title: "Potvrde i obavijesti", sample: "Promjene spremljene", duration: 490, enter: true, effects: [
    ["Potvrda",0,6,.94,0,0],["Izranjanje",0,27,1,0,.2],["Obavijest",0,-22,.98,0,.2],
    ["Poruka",26,0,1,0,.42],["Uspjeh",0,0,.8,0,.3],["Pečat",0,0,1.14,-3,.1],
    ["Ulet",-17,5,.95,-2,.25],["Diskretno",0,2,1,0,.2]
  ] },
  loading: { title: "Učitavanje", sample: "Učitavanje…", duration: 650, enter: false, effects: [
    ["Disanje",0,0,.97,0,.45],["Puls",0,0,1.04,0,.62],["Ritam",0,-4,1,0,.8],["Ljuljanje",0,0,1,3,.9],
    ["Prolaz",7,0,1,0,.72],["Trag",-7,0,1,0,.72],["Lebdenje",0,-6,1.03,0,.65],["Tihi puls",0,0,1,0,.5]
  ] },
  drop: { title: "Premještanje", sample: "Kolegij", duration: 340, enter: false, effects: [
    ["Slijetanje",0,3,.96,0,.9],["Poravnanje",-4,0,1,-1,1],["Doskok",0,-7,1.02,0,1],
    ["Smještanje",0,0,.93,0,1],["Utor",4,1,.98,1,1],["Otpuštanje",0,0,1.035,0,.85],["Mirni povratak",0,1,.99,0,.8]
  ] },
  focus: { title: "Ulazak u polje", sample: "Pretraži", duration: 380, enter: false, effects: [
    ["Fokus",0,-2,1.015,0,1],["Dah",0,0,.98,0,1],["Osmijeh",0,-3,1.01,-.4,1],["Pomak",4,0,1,0,1],
    ["Odjek",0,1,1.02,0,.9],["Uvučeno",0,2,.985,0,.95],["Plutanje",0,-4,1,0,1],["Signal",-3,0,1.01,0,1]
  ] },
  expand: { title: "Otvaranje detalja", sample: "Detalji", duration: 365, enter: false, effects: [
    ["Rast",0,0,1.05,0,1],["Otklon",5,0,1,0,.95],["Iskorak",0,-5,1.03,0,1],
    ["Naglasak",0,0,.94,0,.9],["Opruga",0,5,.96,0,1],["Zamah",-3,-2,1.03,-1,1]
  ] },
  check: { title: "Kućice i prekidači", sample: "Odabir", duration: 305, enter: false, effects: [
    ["Pečat",0,0,.84,0,1],["Skok",0,-5,1.12,0,1],["Preklop",4,0,1.05,0,1],
    ["Otkucaj",0,0,1.15,0,1],["Zaokret",0,0,1.02,-7,1],["Klik",0,2,.93,2,1]
  ] },
} satisfies Record<string, Group>;
export type Part = keyof typeof classic;
type Catalogue = Omit<Group,"effects"> & {effects:(Recipe|Sequence)[]};
// Persisted indices always refer to the same effect. Append new trajectories after the original poses.
export const groups = Object.fromEntries((Object.keys(classic) as Part[]).map(part=>[
  part,{...classic[part],effects:[...classic[part].effects,...sequences[part]]}
])) as Record<Part,Catalogue>;
export const curves = {
  auto:"Zadana", linear:"Ravnomjerno", "ease-in":"Ubrzanje", "ease-out":"Usporavanje", "ease-in-out":"Meki prijelaz",
};
export const directions = { auto:"Izvorni", up:"Gore", down:"Dolje", left:"Lijevo", right:"Desno" };
export type Point={x:number;y:number;scale:number;turn:number;opacity:number};
export type Tuning = {
  path?:Point[];
  strength:number; speed:number; duration?:number; delay?:number; elasticity?:number;
  curve?:keyof typeof curves; direction?:keyof typeof directions;
};
export const standard: Tuning = { strength: 135, speed: 100 };
export const parts = Object.keys(groups) as Part[];
// Presets are defaults only. Keep the saved per-part overrides independent of the selected style.
const styles = {
  Minimal: {strength:55,speed:140,curve:"ease-out"},
  Smooth: {strength:90,speed:95,curve:"ease-in-out"},
  Elegant: {strength:70,speed:80,curve:"ease-out",delay:30},
  Fluid: {strength:105,speed:90,curve:"ease-in-out",elasticity:25},
  Spring: {strength:125,speed:115,curve:"ease-out",elasticity:85},
  Cinematic: {strength:120,speed:70,curve:"ease-in-out",delay:55},
} satisfies Record<string,Tuning>;
type Style = keyof typeof styles;
export const motionStyles=Object.keys(styles) as Style[];
const defaults:Record<Part,Record<Style,number>>={
  // The six columns correspond to the styles above, keyed to avoid order-dependent lookup.
  page:    {Minimal:10,Smooth:1,Elegant:7,Fluid:20,Spring:23,Cinematic:12},
  dialog:  {Minimal:8,Smooth:11,Elegant:7,Fluid:21,Spring:19,Cinematic:13},
  hover:   {Minimal:14,Smooth:0,Elegant:9,Fluid:15,Spring:25,Cinematic:16},
  press:   {Minimal:0,Smooth:3,Elegant:8,Fluid:12,Spring:10,Cinematic:18},
  menu:    {Minimal:9,Smooth:0,Elegant:5,Fluid:18,Spring:15,Cinematic:10},
  content: {Minimal:9,Smooth:1,Elegant:7,Fluid:17,Spring:16,Cinematic:11},
  tabs:    {Minimal:6,Smooth:4,Elegant:7,Fluid:11,Spring:9,Cinematic:14},
  status:  {Minimal:7,Smooth:0,Elegant:8,Fluid:14,Spring:11,Cinematic:12},
  loading: {Minimal:7,Smooth:0,Elegant:6,Fluid:8,Spring:15,Cinematic:11},
  drop:    {Minimal:6,Smooth:1,Elegant:4,Fluid:7,Spring:2,Cinematic:9},
  focus:   {Minimal:0,Smooth:1,Elegant:2,Fluid:8,Spring:4,Cinematic:10},
  expand:  {Minimal:3,Smooth:0,Elegant:5,Fluid:6,Spring:4,Cinematic:8},
  check:   {Minimal:0,Smooth:2,Elegant:5,Fluid:6,Spring:1,Cinematic:9},
};
export type Motion = Partial<Record<Part, number>> & { style?:Style; tuning?: Partial<Record<Part, Tuning>> };
export function resolveMotion(value:Motion):Motion {
  const style=value.style;
  if(!style)return value;
  const result={...value,tuning:{...value.tuning}};
  for(const part of parts)if(value[part]===undefined){
    result[part]=defaults[part][style];
    result.tuning[part]=styles[style];
  }
  return result;
}
const bounded=(n:number|undefined,min:number,max:number):n is number=>
  typeof n==="number" && Number.isInteger(n) && n>=min && n<=max;
export function parseMotion(raw: unknown): Motion {
  const clean: Motion = {};
  const style=(raw as Motion|null)?.style;
  if(style && motionStyles.includes(style))clean.style=style;
  if (raw && typeof raw === "object") for (const part of parts) {
    const index = (raw as Motion)[part];
    if (typeof index === "number" && Number.isInteger(index) && groups[part].effects[index]) {
      clean[part] = index;
      const t = (raw as Motion).tuning?.[part];
      if (t && Number.isInteger(t.strength) && t.strength >= 50 && t.strength <= 200 &&
          Number.isInteger(t.speed) && t.speed >= 50 && t.speed <= 150) {
        const result:Tuning={strength:t.strength,speed:t.speed};
        if(bounded(t.duration,80,1600))result.duration=t.duration;
        if(bounded(t.delay,0,400))result.delay=t.delay;
        if(bounded(t.elasticity,0,100))result.elasticity=t.elasticity;
        if(typeof t.curve==="string" && Object.hasOwn(curves,t.curve))result.curve=t.curve;
        if(typeof t.direction==="string" && Object.hasOwn(directions,t.direction))result.direction=t.direction;
        if(Array.isArray(t.path)&&t.path.length>=1&&t.path.length<=4&&t.path.every(point=>
          point&&bounded(point.x,-48,48)&&bounded(point.y,-48,48)&&bounded(point.scale,80,120)&&
          bounded(point.turn,-18,18)&&bounded(point.opacity,10,100))){
          result.path=t.path.map(({x,y,scale,turn,opacity})=>({x,y,scale,turn,opacity}));
        }
        (clean.tuning ??= {})[part] = result;
      }
    }
  }
  return clean;
}

export const reduced = () => document.documentElement.matches('[data-focus-session],[data-animation="less"],[data-animation="off"],[data-display-motion="reduce"],[data-look="Focus"]')
  || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function isSequence(recipe:Recipe|Sequence):recipe is Sequence {
  return typeof recipe[1] === "string";
}
export function durationMs(part:Part,index:number,tuning:Tuning){
  const group=groups[part], recipe=group.effects[index];
  const base=recipe && isSequence(recipe) ? Math.max(420,group.duration,recipe.length*90) : group.duration;
  return tuning.duration ?? Math.round(base*100/tuning.speed);
}
function poses(recipe:Recipe|Sequence,enter:boolean,strength:number):Keyframe[]{
  if(isSequence(recipe))return trajectoryFrames(recipe,enter,strength);
  const [,x,y,scale,rotate,opacity]=recipe;
  const factor=strength/100;
  const pose={translate:x*factor+"px "+y*factor+"px",scale:String(1+(scale-1)*factor),
    rotate:rotate*factor+"deg",opacity:Math.max(0,1-(1-opacity)*factor)};
  return enter?[pose,{}]:[{},pose,{}];
}
const running = new WeakMap<Element, Animation>();
export function play(target: Element, part: Part, index: number, tuning = standard, requestedPreview=false) {
  const group=groups[part],recipe=group.effects[index];
  if (!recipe || !target.animate || (!requestedPreview && reduced())) return;
  running.get(target)?.cancel();
  const keyPoses:Keyframe[]=tuning.path?.length
    ?[...(group.enter?[]:[{}]),...tuning.path.map(({x,y,scale,turn,opacity})=>
        poses(["",x,y,scale/100,turn,opacity/100],true,tuning.strength)[0]!),{}]
    :poses(recipe,group.enter,tuning.strength);
  const {direction,curve,elasticity=0,delay=0}=tuning;
  if(!tuning.path && direction && direction!=="auto"){
    const distance=(group.enter?18:4)*tuning.strength/100;
    const d=group.enter?-distance:distance;
    const offset={up:[0,-d],down:[0,d],left:[-d,0],right:[d,0]}[direction];
    const peak=group.enter?0:1;
    keyPoses[peak]={...keyPoses[peak],translate:offset.join("px ")+"px"};
  }
  if(elasticity){
    const bounce=elasticity*(group.enter ? .00055 : .0009);
    keyPoses.splice(-1,0,{scale:String(1+bounce)},{scale:String(1-bounce*.35)});
  }
  const natural=group.enter?(isSequence(recipe)?"cubic-bezier(.24,.62,.34,1)":"cubic-bezier(.18,.76,.22,1)"):"ease-in-out";
  const animation=target.animate(keyPoses,{
    duration:durationMs(part,index,tuning),delay,fill:group.enter?"backwards":"none",
    easing:curve && curve!=="auto"?curve:natural,
  });
  running.set(target,animation);
  return animation;
}
