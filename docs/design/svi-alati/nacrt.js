([icons, state, phone]) => {
  const d = document.querySelector('dialog[open]') || document.querySelector('[role=dialog]');
  const ic = (n) => icons[n] || icons["Tekst"];
  const row = (n, k = "", o = {}) => `<li class="r${o.on ? " on" : ""}${o.off ? " off" : ""}">${ic(o.i || n)}<span class="n">${o.h || n}${o.why ? `<small>${o.why}</small>` : ""}</span>${k ? `<kbd>${k}</kbd>` : ""}</li>`;
  const grp = (t, rows) => `<section><h3>${t}</h3><ul>${rows.join("")}</ul></section>`;
  const search = state === "tablica";
  const m = (a, b, c = "") => `${a}<mark>${b}</mark>${c}`;
  const list = search
    ? grp("Najbolje se podudara", [row("Tablica", "", { on: !phone, h: m("", "Tabl", "ica") }), row("Pretvori retke u tablicu", "", { i: "Tablica", h: m("Pretvori retke u ", "tabl", "icu") })])
      + grp("Uz tablice", [row("Uredi tablicu", "", { off: 1, h: m("Uredi ", "tabl", "icu"), why: "Prvo kliknite u tablicu." }), row("Unakrsna uputnica", "", { why: "Upućuje na tablicu u tekstu." })]) + grp("U vašem radu", [row("Sadržaj", "", { h: m("", "Tabl", "ica 1. Udio lokalnih tema"), why: "Rezultati, stranica 7" }), row("Sadržaj", "", { h: "… kako pokazuje " + m("", "tabl", "ica 1, portali rjeđe …"), why: "Rasprava, stranica 9" })])
    : grp("Za rečenicu u kojoj ste", [row("Navod", "@", { why: "Ova rečenica još nema izvor." }), row("Fusnota", "", { on: !phone, why: "Dodatno objašnjenje na dnu stranice." })])
      + grp("Zadnje korišteno", [row("Komentiraj", "Ctrl Alt M"), row("Stil i poravnanje"), row("Izvoz rada")])
      + grp("Umetni", [row("Tablica"), row("Slika"), row("Unakrsna uputnica"), row("Formula"), row("Znakovi"), row("Prijelom stranice")]);
  const tabs = ["Sve", "Umetni", "Oblikuj", "Izvori", "Provjeri", "Predaj", "Prikaz"].map((t, i) => `<button class="${i === 0 ? "cur" : ""}">${t}</button>`).join("");
  const lines = (a) => a.map((w) => `<i style="width:${w}%"></i>`).join("");
  const prev = search ? `
    <div class="zlist"><p>Udio lokalnih tema razlikuje se prema vrsti medija (tablica 1).</p>
      <p class="cap">Tablica 1. Udio lokalnih tema</p>
      <table><tr><th>Medij</th><th>Objave</th><th>Udio</th></tr><tr><td>Radio</td><td>48</td><td>62 %</td></tr><tr><td>Portal</td><td>112</td><td>41 %</td></tr></table>
      <p class="src">Izvor: izrada autora</p>${lines([100, 94, 60])}</div>
    <div class="ttl"><h2>Tablica</h2><span>3 retka, 3 stupca</span></div><div class="pick">${Array.from({ length: 32 }, (_, i) => `<b class="${i % 8 < 3 && i < 24 ? "in" : ""}"></b>`).join("")}</div>
    <p class="fac">${icons["Zahtjevi fakulteta i nastavnika"]}<span>Vaš fakultet traži naslov iznad tablice i izvor ispod nje. Mjesta za oboje dodajemo sami.</span></p>
    <button class="go">Umetni tablicu<kbd>Enter</kbd></button>` : `
    <div class="zlist foot">${lines([100, 96])}<p>Lokalni mediji tijekom kampanje češće prenose izjave nego što ih provjeravaju.<sup>1</sup> Zato je</p>${lines([100, 72])}
      <hr><p class="fn"><sup>1</sup> Prema analizi objava u razdoblju od rujna do studenoga.</p></div>
    <div class="ttl"><h2>Fusnota</h2><span>Broj dolazi na mjesto kursora</span></div><p class="field">Prema analizi objava u razdoblju od rujna do studenoga.<u></u></p>
    <p class="fac">${icons["Zahtjevi fakulteta i nastavnika"]}<span>Vaš fakultet traži bilješke u veličini 10. Tako izlazi i u Wordu.</span></p>
    <button class="go">Umetni fusnotu<kbd>Enter</kbd></button>`;
  d.innerHTML = `<div class="ap${phone ? " ph" : ""}"><header>${state === "fusnota" ? `<span class="bk" style="flex:1;color:#e8c88e">‹ Svi alati</span>` : `${icons["Pronađi"]}<span class="q${search ? " typed" : ""}">${search ? "tabl" : "Što želite napraviti?"}</span>`}<button class="x" aria-label="Zatvori">${phone ? "Zatvori" : "<kbd>Esc</kbd>"}</button></header>
    ${search || state === "fusnota" ? "" : `<nav>${tabs}</nav>`}<div class="b">${state === "fusnota" ? "" : `<div class="l">${list}</div>`}${phone && state !== "fusnota" ? "" : `<aside>${prev}</aside>`}</div></div>`;
  const st = document.createElement("style");
  st.textContent = `
  dialog[open],[role=dialog]{padding:0!important;overflow:hidden!important;${phone ? "" : "width:940px!important;max-width:940px!important;height:660px!important;max-height:660px!important;margin:auto!important;"}${phone ? "position:fixed!important;inset:auto 0 0!important;margin:0!important;width:100%!important;max-width:none!important;height:760px!important;max-height:none!important;border-radius:20px 20px 0 0!important" : ""}}
  .ap{--g:#e8c88e;--t:#f4f1ea;--m:#a8a59d;--l:#30312f;height:100%;display:flex;flex-direction:column;color:var(--t);font-size:15px;line-height:1.4;letter-spacing:0;text-align:left}
  .ap *{box-sizing:border-box;margin:0}.ap button{font:inherit;background:none;border:0;color:inherit;padding:0}
  .ap header{display:flex;align-items:center;gap:14px;padding:0 24px;height:76px;flex:none}.ap header>svg{width:22px;height:22px;color:var(--g)}
  .ap .q{flex:1;font-size:21px;color:var(--m);position:relative}.ap .q.typed::before{content:"";position:absolute;left:-3px;top:3px;height:24px;width:2px;background:var(--g)}
  .ap .q.typed{color:var(--t)}.ap .q.typed::before{left:42px}
  .ap kbd{font-size:12px;line-height:1;font-weight:500;font-family:inherit;color:var(--m);background:#262725;border-radius:5px;padding:5px 7px;white-space:nowrap}
  .ap nav{display:flex;gap:26px;padding:0 24px;border-bottom:1px solid var(--l);flex:none;overflow:hidden}.ap nav button{padding:0 0 13px;color:var(--m);position:relative;white-space:nowrap}
  .ap nav .cur{color:var(--t);font-weight:600}.ap nav .cur::after{content:"";position:absolute;inset:auto 0 -1px;height:2px;background:var(--g)}
  .ap .b{flex:1;display:grid;grid-template-columns:${phone ? "1fr" : "1fr 400px"};min-height:0;${search ? "border-top:1px solid var(--l)" : ""}}
  .ap .l{padding:18px 12px;overflow:hidden;position:relative}.ap .l::after{content:"";position:absolute;inset:auto 0 0;height:56px;background:linear-gradient(transparent,#191a1a)}.ap section+section{margin-top:18px}
  .ap h3{font-size:13px!important;line-height:1.4!important;font-weight:500!important;letter-spacing:0!important;color:var(--m);padding:0 12px 6px}
  .ap ul{list-style:none;padding:0}.ap .r{display:flex;align-items:center;gap:14px;min-height:38px;padding:6px 12px;border-radius:9px}.ap .r svg{width:19px;height:19px;color:var(--m);flex:none}
  .ap .r .n{flex:1}.ap .r small{display:block;font-size:13px;color:var(--m)}.ap .r.on{background:#2d2a22}.ap .r.on svg,.ap .r.on .n{color:var(--g)}.ap .r.on .n{font-weight:600}
  .ap .r.off .n,.ap .r.off svg{color:#85837c}.ap .r.off small{color:var(--m)}.ap mark{background:none;color:var(--g);font-weight:600}
  .ap aside{background:#121313;border-left:1px solid var(--l);padding:28px 28px 26px;display:flex;flex-direction:column}
  .ap .zlist{background:#fdfcf8;color:#1d1d1b;height:236px;border-radius:2px;padding:26px 30px;font:14.5px/1.5 "Times New Roman","Liberation Serif",serif;box-shadow:0 10px 30px rgb(0 0 0/.45);overflow:hidden;flex:none}
  .ap .zlist i{display:block;height:5px;border-radius:3px;background:#e2dfd6;margin:9px 0}.ap .zlist sup{font-size:.68em;line-height:0;color:#7a5c14;font-weight:700}
  .ap .zlist.foot{display:flex;flex-direction:column}.ap .zlist hr{width:34%;border:0;border-top:1px solid #1d1d1b;margin:auto 0 7px}.ap .fn{font-size:12.5px;line-height:1.35}
  .ap .cap,.ap .src{font-size:12.5px;margin-top:7px!important}.ap .zlist table{width:100%;border-collapse:collapse;font-size:13px;margin-top:4px}.ap .zlist td,.ap .zlist th{border:1px solid #1d1d1b;padding:2px 8px;text-align:left;font-weight:400;color:#1d1d1b;background:none}.ap .zlist th{font-weight:700}
  .ap h2{font-size:21px!important;line-height:1.3!important;font-weight:600!important;margin-top:24px;color:var(--t)}.ap .d{margin-top:6px;color:#d3d0c8}.ap .fac{display:flex;gap:10px;margin-top:14px;font-size:14px;color:var(--m)}.ap .fac svg{width:18px;height:18px;flex:none;color:var(--g);margin-top:1px}
  .ap .ttl{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-top:20px}.ap .ttl h2{margin-top:0}.ap .ttl span{font-size:14px;color:var(--m)}
  .ap .field{margin-top:12px;background:#1e1f1e;border:1px solid var(--g);border-radius:9px;padding:11px 13px;min-height:70px;line-height:1.45}.ap .field u{text-decoration:none;border-left:2px solid var(--g);margin-left:2px}.ap .r.on small{font-weight:400}.ap.ph .go kbd{display:none}
  .ap .pick{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-top:12px}.ap .pick b{height:19px;border-radius:3px;background:#222322;border:1px solid #393a37}.ap .pick b.in{background:#6d5a35;border-color:var(--g)}
  .ap.ph aside{border:0;background:none;padding:18px 20px 26px}.ap .bk{font-weight:600}.ap.ph .zlist{height:290px}.ap.ph .field{font-size:16px;min-height:96px}
  .ap .go{margin-top:auto;background:var(--g);color:#1b1a16;height:46px;border-radius:9px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:12px}.ap .go kbd{background:rgb(0 0 0/.13);color:#1b1a16}
  .ap.ph header{height:68px;padding:0 20px}.ap.ph .q{font-size:19px}.ap.ph nav{padding:0 20px;gap:24px}.ap.ph .r{min-height:48px;font-size:16px}.ap.ph .r kbd{display:none}.ap.ph .x{color:var(--g);font-weight:600}`;
  document.head.append(st); document.querySelectorAll(".ap h2,.ap h3").forEach((h) => { h.style.fontFamily = getComputedStyle(d).fontFamily; });
}
