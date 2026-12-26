// Postavlja temu iz adrese prije prvog iscrtavanja: aplikacija otvara okvir s ?tema=light ili ?tema=dark.
// Bez ovoga svijetla tema bi nakratko vidjela zadani tamni izgled, do poruke studio-init. Prihvaćaju se samo te dvije vrijednosti.
(function () {
  var match = /[?&]tema=(light|dark)(?:&|$)/.exec(location.search);
  if (match) document.documentElement.dataset.theme = match[1];
})();
