// Loaded only by the fictional manuscript and its editable sample.
(()=>{
'use strict';
const samples={
  a:'Za mnoge mlade prvi susret s politikom odvija se na internetu. Objava prijatelja ili poziv na prosvjed mogu potaknuti razgovor o temi koja je do jučer djelovala daleko.',
  b:'Pitanje je kada se takav razgovor pretvara u djelovanje. U ovom radu istražujem vezu između praćenja političkih sadržaja na internetu i sudjelovanja mladih u politici.',
  j:'Studenti koji češće prate političke sadržaje u našem su uzorku češće naveli barem jednu aktivnost izvan mreže.',
  n:'U promatranom su uzorku češće praćenje političkih sadržaja i sudjelovanje izvan mreže povezani.'
};
const exampleGuide=()=>({group:'Seminarska grupa A',title:'Provjera prije predaje',intro:'Provjerite mogu li drugi čitatelji pratiti put od pitanja do zaključka.',items:['Označi istraživačko pitanje.','Provjeri koju mjeru opisuje metodologija.','Pronađi tvrdnju koja traži dodatno obrazloženje.']});

window.D30.reviewExamples={
  alternate(b){return Object.hasOwn(samples,b.id)?samples[b.id]:b.text},
  drafting(c,d,by){
    if(by(c,'b'))d.pledges.push({id:'goal1',name:'Povezanost praćenja objava i sudjelovanja',start:'b',finding:'j',end:'n',closed:!!(by(c,'j')&&by(c,'n'))});
    if(by(c,'c'))d.pledges.push({id:'goal2',name:'Od čitanja objave do odluke o sudjelovanju',start:'c',finding:'k',end:'',closed:false});
    d.language.terms=[['politička participacija','political participation'],['prigodni uzorak','convenience sample']];
  },
  exampleGuide,
  parts(c,get){
    if(['b','g','j'].every(id=>get(c,id)))return {question:'b',method:['g','h','i'].filter(id=>get(c,id)),results:['j','k'].filter(id=>get(c,id))};
  },
  mentoring(c,a,get,stamp,changed){
    const b=get(c,'b'),g=get(c,'g');
    if(b)a.advice.push({...stamp(c,b),id:c.uid(),example:true,title:'Što upitnik zapravo mjeri?',options:[
      'Uskladi istraživačko pitanje s podacima o već poduzetim aktivnostima. Pojasni što se tada može zaključiti.',
      'Zadrži pitanje o spremnosti pa objasni što bi još trebalo izmjeriti i jasno označi ograničenje dostupnih podataka.'
    ]});
    if(g&&changed(g.text,'Anketni upitnik ispunilo je 120 studenata. Poziv na sudjelovanje podijeljen je u studentskim grupama.')){
      a.agreements.push({...stamp(c,g),text:'Anketni upitnik ispunilo je 120 studenata. Poziv na sudjelovanje podijeljen je u studentskim grupama.',
        id:c.uid(),version:'Ogledna ranija verzija',title:'Opiši tko je primio poziv i kako su odabrani sudionici.',example:true,by:'mentor',phase:'open',history:[]});
    }
  }
};
})();

D30.reviewReferences=[{id:'ref1',who:'Verba, Sidney i Nie, Norman H.',year:'1972',name:'Participation in America: Political Democracy and Social Equality'},{id:'ref2',who:'van Deth, Jan W.',year:'2014',name:'A conceptual map of political participation'}];
