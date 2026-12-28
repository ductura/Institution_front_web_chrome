// Named waypoints form individual trajectories. Use independent transform properties
// so a positioned dialog, a scaled page and a draggable tile retain their own transform.
function poses(f:number) {
  const size=(n:number)=>1+n*f;
  const move=(x:number,y:number)=>({translate:x*f+"px "+y*f+"px"});
  const turn=(n:number)=>({rotate:n*f+"deg"});
  const stretch=(x:number,y:number)=>({scale:size(x)+" "+size(y)});
  const fade={opacity:Math.max(0,1-f)};
  const rim=(s:string)=>({clipPath:"inset("+s+")"});
  const cut=Math.min(100,75*f)+"%";
  const half=Math.min(50,40*f)+"%";
  return {
    veil:fade, far:{...fade,scale:String(size(-.18))}, near:{...fade,scale:String(size(.12))},
    rise:{...move(0,24),...fade}, fall:{...move(0,-24),...fade},
    inLeft:{...move(-28,0),...fade}, inRight:{...move(28,0),...fade},
    shutter:rim(half+" 0"), curtain:rim("0 "+half), box:rim(half+" round 30%"),
    unroll:rim("0 0 "+cut), bottom:rim(cut+" 0 0"), edge:rim("0 "+cut+" 0 0"),
    corner:rim(cut+" 0 0 "+cut+" round 20%"), open:rim("0 round 0%"),
    iris:{clipPath:"circle("+Math.max(0,65-50*f)+"% at 50% 50%)"},
    circle:{clipPath:"circle(75% at 50% 50%)"},
    up:move(0,-5), down:move(0,4), left:move(-5,0), right:move(5,0),
    nw:move(-4,-3), sw:move(-4,3), ne:move(4,-3), se:move(4,3),
    hop:move(0,-9), tap:move(0,2), recoil:move(-2,0), tick:move(2,0),
    cw:turn(4), ccw:turn(-4), lean:turn(-1.5), tilt:turn(1.5),
    hinge:{rotate:"x "+(-32*f)+"deg",...fade}, leaf:{rotate:"y "+(38*f)+"deg",...fade},
    wink:{rotate:"y "+(19*f)+"deg"}, nod:{rotate:"x "+(22*f)+"deg"},
    wide:stretch(.07,-.09), tall:stretch(-.06,.1), flat:stretch(.02,-.16),
    narrow:stretch(-.12,.02), widen:stretch(.06,0), long:stretch(0,.08),
    pop:stretch(.065,.065), dip:stretch(-.055,-.055), settle:stretch(-.02,-.02),
    light:{filter:"brightness("+size(.3)+")"}, low:{opacity:size(-.22)},
    soft:{filter:"blur("+2*f+"px)"}, rest:{translate:"0px 0px",scale:"1",rotate:"0deg"},
  } satisfies Record<string,Keyframe>;
}
type Pose=keyof ReturnType<typeof poses>;
export type Sequence=[string,Pose,Pose,...Pose[]];
export function trajectoryFrames([, ...steps]:Sequence,enter:boolean,strength:number):Keyframe[]{
  const map=poses(strength/100);
  return [...(enter?[]:[{}]),...steps.map(key=>map[key]),{}];
}

export const sequences = {
  page:[
    ["Kino","shutter","open"],["Zavjesa","curtain","open"],["Objektiv","iris","circle"],
    ["Iz kuta","corner","open"],["Panorama","edge","open","recoil"],["Projekcija","box","open","settle"],
    ["Listanje","leaf","lean","rest"],["Preklop","hinge","tap"],["Izravnavanje","inLeft","ne","tick"],
    ["Korak unatrag","near","dip","settle"],["Okvir","far","widen","rest"],["Preko praga","rise","nw","tap"]
  ],
  dialog:[
    ["Otključavanje","box","open","pop"],["Filmski rez","shutter","open","long"],["Iz središnje osi","curtain","open","widen"],
    ["Podizna vrata","bottom","open"],["Poklopac","hinge","up","tap"],["Zakret vrata","leaf","ccw","tilt"],
    ["Spuštena kartica","fall","wide","up"],["Iz dubine","far","pop","settle"],["Magnet","inRight","left","tick"],
    ["Fotografija","near","soft","rest"],["Sklizak rub","inLeft","se","lean"],["Iz dlana","rise","tall","wide"]
  ],
  menu:[
    ["Roleta","unroll","open"],["Iz desnog kuta","corner","open","lean"],["Rasklapanje","hinge","long","settle"],
    ["Skok s tipke","far","tall","tap"],["Bočno otvaranje","edge","open","widen"],["Na opruzi","fall","down","up","tap"],
    ["Omotnica","shutter","open","up"],["Njihanje lista","leaf","tilt","lean"],["Iz uske trake","curtain","open","dip"],
    ["Iz ladice","bottom","open","tap"],["Na tračnici","inLeft","right","recoil"],["Luk prema dolje","inRight","sw","tap"]
  ],
  content:[
    ["Razvijanje","unroll","open","long"],["Fotookvir","box","open","light"],["Album","leaf","widen","settle"],
    ["Skeniranje","edge","open","light"],["Dizalo","bottom","open","up"],["Vodoravni raspor","shutter","open","wide"],
    ["Odraz","rise","up","flat"],["Lebdeći list","fall","ne","lean"],["Mehanički ulaz","inLeft","narrow","tick"],
    ["Dubinska oštrina","soft","light","settle"],["Na postolju","hinge","tall","rest"],["Uvez","curtain","open","tilt"]
  ],
  status:[
    ["Štambilj","near","flat","pop"],["Kapsula","curtain","open","light"],["Bljesak potvrde","far","light","dip"],
    ["Iskačuća poruka","rise","hop","wide","up"],["Na vrpci","edge","open","left"],["Stiže pošta","hinge","down","tilt"],
    ["Balončić","iris","circle","pop"],["Otkucaji","veil","pop","dip","pop"],["Zastavica","inRight","ccw","cw","lean"],
    ["Signal odozgo","fall","light","tap"],["Pristajanje","inLeft","se","up"],["Iz džepa","corner","open","tall"]
  ],
  hover:[
    ["Orbita","nw","ne","se","sw"],["Zamah krila","wink","widen","tilt"],["Iskra","light","up","settle"],
    ["Gumena traka","wide","tall","widen"],["Približi pa zastani","dip","pop","rest"],["Odmicanje","left","ne","tick"],
    ["Na vjetru","lean","cw","ccw","tilt"],["Valjak","nod","up","long"],["Dva koraka","recoil","tick","right"],
    ["Zaron","sw","se","up"],["Živa opruga","tap","hop","down","up"],["Zrcalo","narrow","wink","light"]
  ],
  press:[
    ["Mehanički klik","tap","flat","up"],["Stisni i pusti","dip","wide","pop"],["Trzaj","right","recoil","tick"],
    ["Preokret","nod","flat","long"],["Otpor","narrow","widen","settle"],["Dvoklik","dip","rest","dip"],
    ["Dijagonala","se","nw","tap"],["Zupčanik","cw","lean","tilt"],["Staklena tipka","low","light","settle"],
    ["Raketa","down","hop","tap"],["Udarac","ccw","flat","tilt"],["Klatno","sw","ne","se","recoil"]
  ],
  tabs:[
    ["Sidro","down","wide","rest"],["Preskok","ne","right","tap"],["Brava","left","right","settle"],
    ["Uvezivanje","narrow","light","widen"],["Označivač","up","long","tap"],["Kotačić","lean","wink","tilt"],
    ["Podcrtavanje","flat","widen","light"],["Zibanje","sw","se","sw"],["Prelistaj","wink","left","tick"],
    ["Povratni val","right","up","recoil"],["Povećalo","pop","light","settle"],["Sklopka","tick","dip","right"]
  ],
  loading:[
    ["Kružnica","up","right","down","left","up"],["Metronom","ccw","rest","cw","rest","ccw"],["Tri točke","low","rest","low","rest","low"],
    ["Plima","sw","up","se","down"],["Pješčani sat","narrow","tall","wide","flat"],["Ubrzanje","recoil","right","ne","light"],
    ["Svjetionik","low","rest","light","rest"],["Poskakivanje","hop","flat","up","tap"],["Propeler","nod","wink","nod"],
    ["Osam","nw","sw","rest","ne","se"],["Odbrojavanje","long","settle","dip","pop"],["Koračanje","nw","left","ne","right"]
  ],
  drop:[
    ["Meki jastuk","down","flat","tall","settle"],["Priključak","sw","right","recoil"],["Utisak","pop","wide","light"],
    ["Kamenčić","hop","down","up","tap"],["Poravnaj rub","cw","left","lean"],["Kocka","wink","nod","down"],
    ["Vaga","se","sw","se","tap"],["Privez","nw","tap","tick"],["Odskok u stranu","down","ne","right","tap"],
    ["Težište","ccw","se","tilt"],["Uskakanje","narrow","down","widen"],["Kočenje","right","wide","recoil","settle"]
  ],
  focus:[
    ["Osvjetljenje","low","light"],["Uvod u redak","recoil","widen","tick"],["Otvori polje","narrow","long","rest"],
    ["Ispod prsta","tap","up","settle"],["Ključ","lean","tick","rest"],["Odbljesak","light","widen","settle"],
    ["Blagi nagib","nod","tilt","rest"],["Poziv","recoil","tick","recoil"],["Povećanje retka","long","wide","settle"],
    ["Pomak unutar retka","left","tick","rest"],["Buđenje","dip","light","up"],["Fina prilagodba","settle","tilt","lean"]
  ],
  expand:[
    ["Harmonika","flat","long","wide","rest"],["Otklopi","nod","down","up"],["Odskočna daska","tap","tall","hop","rest"],
    ["Vertikalni val","up","down","tap"],["Razdvoji","narrow","widen","long"],["Poluga","cw","down","lean"],
    ["Dodatni sloj","dip","up","pop"],["Zaslon","wink","wide","light"],["Dijagonalni ulaz","nw","se","tick"],
    ["Spirala","lean","pop","cw","settle"],["Ručica","recoil","ne","tap"],["Pregib","tall","flat","up"]
  ],
  check:[
    ["Potpis","sw","tap","ne"],["Iskra potvrde","dip","light","pop"],["Kovanica","wink","narrow","pop"],
    ["Pucketanje","flat","pop","settle"],["Prijelom","lean","down","cw"],["Elektromagnet","left","right","tick"],
    ["Zvončić","cw","ccw","tilt","lean"],["Žabica","wide","hop","flat"],["Trokut","sw","up","se"],
    ["Dvaput","pop","dip","pop","settle"],["Nagib prekidača","nod","tick","tilt"],["Zakopčavanje","ne","dip","light"]
  ],
} satisfies Record<string,Sequence[]>;
