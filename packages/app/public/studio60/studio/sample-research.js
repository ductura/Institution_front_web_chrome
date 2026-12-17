// Loaded only by the mentor and student sample pages. Every call returns fresh work data.
(() => {
  'use strict';
  window.D30.sampleResearch = {
    attachment(id){return {id,name:'Ogledni prilog ankete',pages:2};},
    literature(c,d,block,PDF){
      const A='demo-anketa', B='demo-pozivi', C='demo-okvir';
      d.rows=[
        {id:A,who:'Skupina A',name:'Ogledni prilog ankete',file:PDF,demo:true,method:'Upitnik s dvije skupine',sample:'120 studenata, po 60 u skupini',finding:'Aktivnost navodi 38 od 60 naspram 24 od 60 studenata.',limit:'Prigodni uzorak. Uzrok razlike nije utvrđen.'},
        {id:B,who:'Skupina B',name:'Poziv na javnu raspravu',demo:true,method:'Pregled otvorenih odgovora',sample:'19 sudionika javne rasprave',finding:'Izravan poziv prijatelja ili kolege spominje 13 sudionika.',limit:'Odgovori opisuju samo jednu vrstu aktivnosti.'},
        {id:C,who:'Skupina C',name:'Kako brojiti aktivnosti',demo:true,method:'Usporedba dviju definicija',sample:'Ogledni primjeri aktivnosti',finding:'Šira definicija uključuje i dijeljenje poziva na mreži.',limit:'Drukčiji kriteriji mijenjaju opseg usporedbe.'}
      ];
      d.relations=[
        {id:'r-ab',from:A,to:B,type:'add',note:'Odgovori o osobnom pozivu dopunjuju usporedbu skupina.'},
        {id:'r-ac',from:A,to:C,type:'differ',note:'Računa li se i dijeljenje poziva na mreži ili samo sudjelovanje izvan nje?'},
        {id:'r-bc',from:B,to:C,type:'agree',note:'Odlazak na javnu raspravu ubraja se u aktivnosti u oba prikaza.'}
      ];
      const usable=(id,rx)=>rx.test(block(c,id)?.text||'');
      for(const [id,source,b,type,target,rx] of [
        ['d1',A,'g','data','i',/120/],['d2',A,'j','data','n',/38.*24/],
        ['d3',A,'h','context','l',/upitnika/i],['d4',B,'k','data','o',/19.*13/],
        ['d5',C,'h','context','',/upitnika/i],['d6',C,'e','context','',/snimku/]
      ])if(usable(b,rx))d.links.push({id,source,block:b,type,target:block(c,target)?target:'',demo:true});
      if(usable('g',/120/))d.excerpts.push({
        id:'sample-g',source:A,block:'g',page:'1',demo:true,mark:'s-g',status:'open',note:'',
        before:'Sudionici ankete\n120 studenata u dobi od 18 do 25 godina.',
        quote:'Poziv na sudjelovanje\nStudentske grupe triju zagrebačkih fakulteta.',
        after:'Skupine za usporedbu\nDvije skupine od po 60 sudionika.'
      });
    },
    science(st,sets,{setup,observe,snapshot}){
      const d=sets.find(item=>item.id==='groups');
      if(!d)return;
      const f=setup(d);
      if(!observe(d,f).error)st.saved.push(snapshot(d,{...f,label:'Razlika između dviju skupina'},'Ogledni izračun','Student','sample'));
      st.notes.push({id:'demo',label:'Prikazati udjele po skupinama',why:'Skupine imaju zasebne osnovice. Broj aktivnih promatramo u odnosu na broj sudionika u svakoj skupini.',alt:'Usporedba samo apsolutnih brojeva.',kind:'Analiza',pid:'j',sid:d.id,when:'Ogledni primjer',actor:'Student'});
    }
  };
})();
