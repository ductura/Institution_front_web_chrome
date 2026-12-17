"use strict";
// Fictional, immutable versions of a short manuscript, separate from the local discussion.
const title='Politička participacija mladih u digitalnom dobu';
const student='Lana Horvat', teacher='Marko Kovač';
const dates=['17. studenoga','28. studenoga','11. prosinca'];
const shortDates=['17. 11.', '28. 11.', '11. 12.'];
const chapters=[
  {id:'uvod',title:'Uvod',blocks:[
   ['a','Društvene mreže mijenjaju način na koji mladi sudjeluju u politici. Mnogi mladi prvi put čuju za izbore upravo na internetu.',
     'Za mnoge mlade prvi susret s politikom odvija se na internetu. Objava prijatelja ili poziv na prosvjed mogu potaknuti razgovor o temi koja je do jučer djelovala daleko.',
     'Za mnoge mlade prvi susret s politikom danas se odvija na društvenim mrežama. Objava prijatelja, kratki video ili poziv na prosvjed mogu potaknuti razgovor o temi koja je do jučer djelovala daleko.'],
   ['b','Ovaj rad proučava kako mladi sudjeluju u politici.',
     'Pitanje je kada se takav razgovor pretvara u djelovanje. U ovom radu istražujem vezu između praćenja političkih sadržaja na internetu i sudjelovanja mladih u politici.',
     'Pitanje je kada se takav razgovor pretvara u djelovanje. U ovom radu istražujem vezu između praćenja političkih sadržaja na internetu i spremnosti mladih da se uključe u politički život izvan mreže.'],
   ['c','Promatram studente u Zagrebu.',
     'U središtu su istraživanja studenti u Zagrebu. Posebno me zanima što se događa između čitanja objave i odluke da se potpiše peticija, ode na javnu raspravu ili glasa na izborima.',
     'U središtu su istraživanja studenti u Zagrebu. Posebno me zanima što se događa između čitanja objave i odluke da se potpiše peticija, ode na javnu raspravu ili glasa na izborima.']
  ]},
  {id:'okvir',title:'Teorijski okvir',blocks:[
   ['d','Sudjelovanje u politici ima različite oblike.',
     'Politička participacija obuhvaća različite aktivnosti kojima građani nastoje utjecati na političke odluke.',
     'Političku participaciju promatram kao skup aktivnosti kojima građani nastoje utjecati na donošenje javnih odluka. Izlazak na izbore samo je jedan od mogućih načina sudjelovanja.'],
   ['e','Društvene mreže povezuju građane s političarima.',
     'Na društvenim mrežama granica između informiranja i sudjelovanja često je nejasna. Nije svejedno tko dijeli poziv na raspravu.',
     'Pogledati snimku sjednice gradskog vijeća, podijeliti je s prijateljima i poslati prijedlog vijeću tri su povezane, ali različite radnje. Prva govori o izloženosti informacijama, druga o njihovu širenju, a treća o pokušaju da se utječe na odluku.'],
   ['s','','','Političkom participacijom ovdje smatram dobrovoljno djelovanje usmjereno na javnu odluku (van Deth, 2014).'],
   ['f','Važna je i uloga prijatelja.',
     'Poziv bliske osobe može olakšati prvi korak prema sudjelovanju.',
     'Važan je i odnos s osobom koja prenosi poruku. Poziv kolegice s kojom student svakodnevno razgovara može imati drukčiju težinu od iste poruke objavljene na službenoj stranici udruge.']
  ]},
  {id:'metoda',title:'Metodologija',blocks:[
   ['g','Za potrebe rada planirala sam provesti anketu među mladima.',
     'Anketni upitnik ispunilo je 120 studenata. Poziv na sudjelovanje podijeljen je u studentskim grupama.',
     'U istraživanju je sudjelovalo 120 studenata u dobi od 18 do 25 godina. Poziv na sudjelovanje u anketi podijeljen je u studentskim grupama triju zagrebačkih fakulteta.'],
   ['r','','U drugoj fazi planirana je usporedba s još tri fakulteta.',''],
   ['h','Upitnik sadrži pitanja o medijima i politici.',
     'Prvi dio upitnika obuhvatio je učestalost susreta s političkim sadržajima. U drugom dijelu ispitanici su naveli koje su aktivnosti poduzeli u proteklih dvanaest mjeseci.',
     'Prvi dio upitnika obuhvatio je učestalost susreta s političkim sadržajima. U drugom dijelu ispitanici su naveli koje su aktivnosti poduzeli u proteklih dvanaest mjeseci i tko ih je na njih pozvao.'],
   ['i','Sudjelovanje je dobrovoljno.',
     'Uzorak je prigodan. Rezultati se odnose na ispitanike koji su se odazvali pozivu.',
     'Budući da je riječ o prigodnom uzorku, zaključci su ograničeni na studente koji su se odazvali pozivu. Putem istih grupa možda su lakše dosegnuti upravo oni koji češće prate objave.']
  ]},
  {id:'rezultati',title:'Rezultati',blocks:[
   ['j','Rezultate ću usporediti po skupinama.',
     'Studenti koji češće prate političke sadržaje u našem su uzorku češće naveli barem jednu aktivnost izvan mreže.',
     'Među 60 studenata koji svakodnevno prate političke objave njih 38 navelo je barem jednu aktivnost izvan mreže. U jednako velikoj skupini onih koji takve sadržaje prate rjeđe to su navela 24 studenta.'],
   ['k','Zanima me odaziv na javne rasprave.',
     'Kod odlaska na javne rasprave važnu je ulogu imao poziv prijatelja ili kolege.',
     'Od 19 sudionika koji su bili na javnoj raspravi, njih 13 spomenulo je izravan poziv prijatelja ili kolege. U odgovorima na otvoreno pitanje nekoliko je sudionika opisalo kako su na raspravu otišli zajedno.']
  ]},
  {id:'rasprava',title:'Rasprava',blocks:[
   ['l','Razmotrit ću druge moguće razloge za sudjelovanje.',
     'Razlika između dviju skupina ostavlja otvorenim pitanje smjera povezanosti. Studenti koje politika već zanima možda će češće pratiti vijesti i samostalno tražiti prilike za sudjelovanje.',
     'Razlika između dviju skupina ostavlja otvorenim pitanje smjera povezanosti. Studenti koje politika već zanima možda će češće pratiti vijesti i samostalno tražiti prilike za sudjelovanje.'],
   ['m','Vrijedilo bi razgovarati sa studentima.',
     'Razgovori sa studentima mogli bi detaljnije objasniti njihova iskustva.',
     'To bi se moglo istražiti praćenjem iste skupine tijekom semestra. Kratki razgovori nakon konkretnog događaja pomogli bi utvrditi kada je nastala namjera sudjelovanja i što je olakšalo odluku.']
  ]},
  {id:'kraj',title:'Zaključak',blocks:[
   ['n','U zaključku ću se vratiti na istraživačko pitanje.',
     'U promatranom su uzorku češće praćenje političkih sadržaja i sudjelovanje izvan mreže povezani.',
     'U promatranom uzorku studenti koji češće prate političke objave ujedno češće navode iskustvo sudjelovanja izvan mreže. Iz tih se podataka ne može zaključiti da je baš izloženost objavama potaknula sudjelovanje.'],
   ['o','',
     'Buduća bi istraživanja mogla razmotriti ulogu osobnih poznanstava.',
     'Za razumijevanje prijelaza s čitanja na djelovanje korisno je pratiti put konkretne poruke. Pritom vrijedi ispitati tko je uputio poziv i je li se student na njega odazvao sam ili s drugima.']
  ]},
  {id:'literatura',title:'Literatura',blocks:[
    ['p','Verba, Sidney i Nie, Norman H. (1972) Participation in America. New York: Harper & Row.',
      'Verba, Sidney i Nie, Norman H. (1972) Participation in America. New York: Harper & Row.',
      'Verba, Sidney i Nie, Norman H. (1972) Participation in America: Political Democracy and Social Equality. New York: Harper & Row.'],
    ['q','','van Deth, Jan W. (2014) A conceptual map of political participation. Acta Politica 49(3): 349–367.',
      'van Deth, Jan W. (2014) A conceptual map of political participation. Acta Politica 49(3): 349–367.']
  ]}
];
const blocks=chapters.flatMap((section,i)=>section.blocks.map(([id,...versions])=>({id,versions,section:i})));
const block=id=>blocks.find(b=>b.id===id);
const content=(id,v=3)=>block(id)?.versions[v-1]||'';
const counts=[1,2,3].map(v=>blocks.map(b=>content(b.id,v)).join(' ').trim().split(/\s+/).length);
const types={
 ask:{label:'Pitanje',icon:'question'},edit:{label:'Prijedlog',icon:'pen'},good:{label:'Pohvala',icon:'star'},source:{label:'Izvor',icon:'book'},note:{label:'Komentar',icon:'chat'}
};
function seed(){
 const comments=[
 {id:1,kind:'ask',block:'a',quote:'prvi susret s politikom',body:'Što za tebe znači „prvi susret”? Je li dovoljno vidjeti objavu ili je važno i reagirati na nju?',task:'Definiraj što smatraš prvim susretom s politikom.',plan:true},
 {id:2,kind:'edit',block:'b',quote:'spremnosti mladih da se uključe',body:'Upitnik mjeri što su studenti već učinili. Uskladi istraživačko pitanje s onim što mjeriš.',proposal:'uključivanja mladih',task:'Uskladi istraživačko pitanje s pitanjima iz ankete.',plan:true},
 {id:3,kind:'source',block:'d',quote:'skup aktivnosti',body:'Poveži radnu definiciju s izvorom iz literature. Objasni i koji si dio definicije preuzela.',task:'Dodaj izvor uz definiciju političke participacije.'},
 {id:4,kind:'ask',block:'g',quote:'120 studenata',body:'Kako su sudionici došli do upitnika?',resolved:true,replies:[{role:'student',text:'Dodala sam opis poziva i ograničenja takvog uzorka.'}]},
 {id:5,kind:'good',block:'n',quote:'ne može zaključiti',body:'Dobro si odvojila povezanost od uzroka. Tu razliku zadrži i na obrani.',resolved:true}
 ];

 comments.forEach(c=>{c.start=content(c.block).indexOf(c.quote);c.end=c.start+c.quote.length;c.replies??=[];c.version=3;c.author='teacher';c.resolved=!!c.resolved});
 return {comments,plan:[1,2],shared:null,privateText:'Za konzultacije pripremiti primjer razlike između namjere i ponašanja.',planText:'Lana, prije sljedećih konzultacija prođi označene dijelove rada i pripremi pitanja za razgovor.',due:'',drafts:{},replies:{},theme:'dark',paper:'light',scale:100};
}
