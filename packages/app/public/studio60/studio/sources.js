/* Ductura · uz rad otvoren izvor, usporedno čitanje i popisi priloga */
(() => {
  'use strict';
  const {register, h, icon, button, field, select} = window.D30;
  const base = new URL('source-assets/', document.currentScript?.src || document.baseURI);
  const local = file => new URL(file,base).href;
  const attr = (id,name='id') => ' data-'+name+'="'+h(String(id))+'"';
  const q = (ctx,selector) => ctx.root.querySelector(selector);
  const crop = (s,n=72) => String(s||'').length>n ? String(s).slice(0,n).trim()+'…' : String(s||'');
  const paragraphs = ctx => ctx.blocks.filter(b=>b.kind==='p' && b.text.trim());
  const asOptions = list => Object.fromEntries(list.map(([k,t])=>[k,t]));
  const paragraphChoices = ctx => asOptions(paragraphs(ctx).map(b=>[b.id,b.heading+' · '+crop(b.text,54)]));
  const navig = (cmd, glyph, desc, extra='') => button(cmd,'',glyph,'quiet',' title="'+h(desc)+'" aria-label="'+h(desc)+'"'+extra);
  const step = (ctx,key) => q(ctx,'#'+key)?.value;
  const on = (ctx,id,fn) => q(ctx,'#'+id)?.addEventListener('change',e=>fn(e.target.value));
  const bound = (x,lo=0,hi=100)=>Math.max(lo,Math.min(hi,x));
  const option = (k,t,v) => '<option value="'+h(k)+'"'+(k===v?' selected':'')+'>'+h(t)+'</option>';

  // The built-in supplementary PDF is synthetic. Page images are exact local renders.
  const DEMO = 'src-sample-anketa';
  const DEMODOC = {id:DEMO,name:'Ogledni prilog ankete',pages:2};
  const sourceData = ctx => {
    if(!ctx.data.srcPdf){
      ctx.data.srcPdf={files:[],marks:[]};
      const j=ctx.blocks.find(b=>b.id==='j');
      const g=ctx.blocks.find(b=>b.id==='g');
      if(ctx.demo && j && /38/.test(j.text) && /24/.test(j.text)){
        ctx.data.srcPdf.marks.push({id:'s-j',file:DEMO,block:'j',quote:j.text,page:2,rect:[6.5,36.3,87,11]});
      }
      if(ctx.demo && g && /120/.test(g.text)){
        ctx.data.srcPdf.marks.push({id:'s-g',file:DEMO,block:'g',quote:g.text,page:1,rect:[6.5,26.4,87,26.8]});
      }
    }
    return ctx.data.srcPdf;
  };
  const docs = ctx => [...(ctx.demo?[DEMODOC]:[]),...sourceData(ctx).files];
  const getDoc = (ctx,id) => ctx.ui.srcPdf?.original || docs(ctx).find(f=>f.id===id);
  // Only the standalone mentor example has a local attachment shelf. Imported
  // copies, student drafts and the sandbox for signed-in work stay in memory.
  const pdfNotice='PDF je dostupan do ponovnog učitavanja. Tada ponovno odaberi istu datoteku.';
  const example = ctx => ctx.demo && ctx.host==='mentor' && !ctx.imported && !window.D30.host?.nativeTools;
  function openOriginal(ctx,u){
    if(!example(ctx))return;
    const target=new URLSearchParams(location.hash.slice(1));
    const version=target.get('edition'),id=target.get('source');
    if(!/^V[1-3]$/.test(version)||!id)return;
    const doc=window.D30.memory('m.v'+version.slice(1)).srcPdf?.files.find(f=>f.id===id&&!f.temporary);
    if(!doc)return;
    chooseMark(u,null);
    u.original=doc;u.file=id;u.page=bound(Number.parseInt(target.get('page'),10)||1,1,doc.pages);
  }
  const chooseMark = (u,m) => {
    Object.assign(u,{mark:m?.id || '',file:m?.file || u.file,page:m?.page || 1,rect:m?.rect?.slice()||null,block:m?.block || u.block,quote:m?.quote||'',quoteAt:m?.quoteAt,source:m?.source||'',drawing:false});
  };
  function pdfView(ctx){
    if(ctx.args?.preview)return ctx.args.preview;
    const files=docs(ctx), data=sourceData(ctx), blocks=paragraphs(ctx);
    const u=ctx.ui.srcPdf??={};
    if(u.document && u.document!==data){for(const k of Object.keys(u))delete u[k];}
    u.document=data;
    const arg=ctx.args?.block;
    const externalQuote=ctx.quote && ctx.anchor && ctx.anchor!==u.anchor && blocks.find(b=>b.id===ctx.selected && b.text.includes(ctx.quote));
    if(externalQuote && !arg){
      chooseMark(u,null);u.file=u.file||files[0]?.id||'';u.quote=ctx.quote;u.quoteAt=ctx.anchor.offset;u.block=externalQuote.id;u.initialized=true;
    }else if(!u.initialized || (arg && arg!==u.lastArg)){
      const mark=data.marks.find(m=>m.block===(arg||ctx.selected)) || (!arg && data.marks[0]);
      const block=blocks.find(b=>b.id===(arg || mark?.block || ctx.selected))||blocks[0];
      u.block=block?.id || '';
      u.file=files[0]?.id||'';
      chooseMark(u,mark);
      if(!mark && ctx.quote && block?.text.includes(ctx.quote))u.quote=ctx.quote;
      if(ctx.args?.source && u.file!==DEMO)u.source=ctx.args.source;
      if(!u.initialized)openOriginal(ctx,u);
      u.initialized=true;
    }
    u.lastArg=arg;u.anchor=ctx.anchor;
    if(!getDoc(ctx,u.file)){u.file=files[0]?.id||'';u.page=1;u.rect=null;u.mark='';}
    return u;
  }

  const sampleDatabase='ductura.studio60.mentor.sample';
  function sampleFile(id,mode,file){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(sampleDatabase,1);
      request.onupgradeneeded=()=>request.result.createObjectStore('documents');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        try{
          const tx=db.transaction('documents',mode==='read'?'readonly':'readwrite');
          const files=tx.objectStore('documents');
          const op=mode==='read'?files.get(id):mode==='write'?files.put(file,id):files.delete(id);
          tx.oncomplete=()=>resolve(op.result);
          tx.onabort=()=>reject(tx.error);
        }catch(error){reject(error)}
        finally{db.close()}
      };
    });
  }
  const tempFiles = new Map();
  async function openPDF(file,identify=false){
    const [lib,worker]=await Promise.all([import('../pdf.mjs'),import('../pdf.worker.mjs')]);
    // Use PDF.js on the main thread as in the editor's proof reader.
    globalThis.pdfjsWorker=worker;
    const data=new Uint8Array(await file.arrayBuffer());
    // Reconnect only the same private attachment after a reload. The file
    // itself stays in this tab, outside the notes and the sample database.
    const digest=identify&&globalThis.crypto?.subtle
      ?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join(''):'';
    const task=lib.getDocument({
      data,useSystemFonts:true,
      disableAutoFetch:true,disableStream:true,disableRange:true,useWorkerFetch:false,
      disableWorkerRendering:true,useWasm:false,enableXfa:false,verbosity:0
    });
    try{
      const document=await task.promise;
      return {pages:document.numPages,digest,page:n=>document.getPage(n),close:()=>task.destroy()};
    }catch(error){await task.destroy().catch(()=>{});throw error;}
  }
  async function addFile(ctx,file,alive,existing=null){
    if(!file)return;
    const label=q(ctx,existing?'#src-restore':'#src-upload').closest('label');
    if(label){label.setAttribute('aria-busy','true');label.querySelector('input').disabled=true;}
    try{
      if(!(await file.slice(0,1024).text()).includes('%PDF-'))throw new Error('format');
      const pdf=await openPDF(file,ctx.privateReview&&!ctx.imported);
      await pdf.close();
      if(!alive())return;
      const name=file.name.replace(/\.pdf$/i,'');
      if(existing){
        if(existing.pages!==pdf.pages || (existing.digest?existing.digest!==pdf.digest:existing.name!==name)){
          throw new Error('different');
        }
        tempFiles.set(existing.id,file);
        if(pdf.digest)existing.digest=pdf.digest;
        ctx.refresh();
        if(ctx.privateReview)ctx.toast(pdfNotice);
        return;
      }
      const id='pdf-'+ctx.uid();
      const f={id,name,pages:pdf.pages,temporary:true};
      if(pdf.digest)f.digest=pdf.digest;
      if(example(ctx)){
        try{await sampleFile(id,'write',file);delete f.temporary}
        catch{ /* Storage unavailable. The open tab can still display the PDF. */ }
      }
      if(!alive()){
        if(!f.temporary)await sampleFile(id,'remove');
        return;
      }
      if(f.temporary)tempFiles.set(id,file);
      sourceData(ctx).files.push(f);
      const u=ctx.ui.srcPdf;
      chooseMark(u,null);
      u.file=id;u.removing=false;
      if(ctx.privateReview&&f.temporary){
        // File lifetime does not depend on the result of the metadata save.
        ctx.refresh();
        ctx.toast(pdfNotice);
      }else ctx.refresh(f.temporary?'PDF je dostupan do zatvaranja stranice.':'PDF je spremljen u ovom pregledniku.');
    }catch(error){
      if(alive()){
        ctx.toast(error.message==='different'?'PDF se razlikuje od izvornika. Odaberi istu datoteku.':
          error.name==='PasswordException'?'Zaštićeni PDF otvori bez lozinke pa pokušaj ponovno.':'PDF nije moguće otvoriti. Odaberi drugu datoteku.');
        if(label){label.removeAttribute('aria-busy');label.querySelector('input').disabled=false;label.querySelector('input').value='';}
      }
    }
  }
  function renderMarked(text,quote,at){
    const exact=Number.isInteger(at) && quote && text.slice(at,at+quote.length)===quote;
    const i=exact?at:(quote?text.indexOf(quote):-1);
    return i<0 || quote===text?h(text):h(text.slice(0,i))+'<mark>'+h(quote)+'</mark>'+h(text.slice(i+quote.length));
  }
  const rectangleStyle = rect => rect ? 'left:'+rect[0]+'%;top:'+rect[1]+'%;width:'+rect[2]+'%;height:'+rect[3]+'%' : '';
  function renderPdf(ctx){
    const u=pdfView(ctx), files=docs(ctx),file=u.original||getDoc(ctx,u.file),sample=file?.id===DEMO;
    const missing=ctx.privateReview&&!ctx.imported&&file?.temporary&&!tempFiles.has(file.id);
    const block=paragraphs(ctx).find(b=>b.id===u.block);
    const source=ctx.sources.find(s=>s.id===u.source);
    const links=sourceData(ctx).marks;
    const flag=block && u.quote && !block.text.includes(u.quote);
    const uploader='<label class="src-upload">'+icon('FileUp',16)+'<span>Dodaj PDF</span><input id="src-upload" type="file" accept=".pdf,application/pdf" aria-label="Dodaj PDF s uređaja"></label>';
    const pageLink=sample?local('ogledni-prilog.pdf')+'#page='+u.page:
      example(ctx)&&file&&!file.temporary&&!u.original?'?studio=pdf#'+new URLSearchParams({edition:ctx.version,source:file.id,page:u.page}):'';
    const paper=sample?'<img class="src-sheet" draggable="false" alt="'+(u.page===1?'Ogledni uzorak uključuje 120 studenata u dobi od 18 do 25 godina.':'Od 60 sudionika u svakoj skupini, 38 odnosno 24 navode aktivnost izvan mreže.')+'" src="'+h(local('ogledni-'+u.page+'.webp'))+'">':'<canvas class="src-sheet" role="img" aria-label="Stranica '+u.page+' učitanog PDF-a"></canvas>';
    const pages=file?`<div class="src-controls">
            ${navig('src-prev','ChevronLeft','Prethodna stranica',u.page<=1?' disabled':'')}
            <input id="src-page" type="number" aria-label="Broj stranice" min="1" max="${file.pages}" value="${u.page}">
            <span>od ${file.pages}</span>
            ${navig('src-next','ChevronRight','Sljedeća stranica',u.page>=file.pages?' disabled':'')}
          </div>`:'';
    if(u.original)return `<section class="src-wrap d-card d-stack">
      <div class="d-between"><h2>${h(file.name)}</h2>${ctx.args?.preview?button('src-back','Natrag na veze','ArrowLeft','soft'):''}</div>
      <div class="src-pagebar">${pages}${button('src-original','Preuzmi izvornik','Download','soft')}</div>
      <div class="src-pdfstage"><div class="src-page" hidden>${paper}</div>
      <p class="src-progress d-note" aria-live="polite">Otvaram stranicu…</p></div></section>`;
    return `<div class="src-wrap src-evidence">
      <section class="d-card d-stack src-reader">
        <div class="src-filebar">${files.length?select('src-file','Izvorni dokument',asOptions(files.map(f=>[f.id,f.name])),u.file):'<strong>Dokument s uređaja</strong>'}${uploader}</div>
        ${file?`<div class="src-pagebar">
          ${pages}
          <div class="src-controls">
            ${button('src-draw',u.drawing?'Odustani':'Označi','Highlighter',u.drawing?'primary':'soft','aria-pressed="'+!!u.drawing+'"'+(missing?' disabled':''))}
            ${pageLink?`<a class="src-original" href="${h(pageLink)}" target="_blank" rel="noopener" title="Otvori izvornik" aria-label="Otvori izvornik">${icon('ExternalLink',17)}</a>`:
              (ctx.privateReview||D30.host.rehearsal)&&!ctx.imported?`<button type="button" class="src-original" data-do="src-preview" title="Otvori izvornik" aria-label="Otvori izvornik" ${missing?'disabled':''}>${icon('ExternalLink',17)}</button>`:
              navig('src-original','Download','Preuzmi izvornik')}
            ${sample?'':navig('src-confirm','Trash2','Ukloni lokalni PDF')}
          </div>
        </div>
        ${u.removing?`<div class="d-stack"><span>Ukloniti ovaj PDF i sve poveznice na njega iz ${example(ctx)?'prototipa':'Studija'}?</span><div class="d-row">${button('src-remove','Ukloni PDF','Trash2','danger')}${button('src-cancel','Odustani','','soft')}</div></div>`:''}
        <div class="src-pdfstage">
          <div class="src-page ${u.drawing?'src-drawing':''}" ${sample?'':'hidden'}>
            ${paper}<div class="src-highlight" aria-hidden="true" ${u.rect?'style="'+rectangleStyle(u.rect)+'"':'hidden'}></div>
          </div>
          <p class="src-progress d-note" aria-live="polite" ${sample?'hidden':''}>Otvaram stranicu…</p>
        </div>
        ${missing&&!file.digest?`<label class="d-note"><input type="checkbox" id="src-same-file"> Potvrđujem da biram isti PDF. Za ovaj stariji prilog mogu se provjeriti samo naziv i broj stranica.</label>`:''}
        ${missing?`<label class="src-upload">${icon('FileUp',16)} Ponovno poveži PDF<input id="src-restore" type="file" ${file.digest?'':'disabled'} accept=".pdf,application/pdf" aria-label="Ponovno poveži PDF"></label>`:''}
        <div class="src-status d-note">${missing?'Za spremljene oznake odaberi isti PDF s uređaja.':u.drawing?'Povuci okvir oko podatka ili dodirni redak.':sample?'Ogledni prilog sa simuliranim podacima.':file.temporary&&!ctx.privateReview&&!D30.host.rehearsal?'PDF je dostupan do ponovnog učitavanja.':'Datoteka ostaje u ovom pregledniku.'}</div>`:
        '<div class="d-empty">Odaberi lokalni PDF za povezivanje s odlomkom. Datoteka ostaje u pregledniku.</div>'}
      </section>
      <aside class="d-stack src-links">
        <section class="d-card d-stack">
          <div class="d-between"><span class="d-kicker">U radu</span>${block?button('src-jump','Na odlomak','ArrowUpRight','quiet',attr(block.id)):''}</div>
          ${block||paragraphs(ctx).length?select('src-block','Odlomak',paragraphChoices(ctx),u.block):`<p class="d-note">${ctx.privateReview&&ctx.teacher&&!ctx.imported?'PDF možeš otvoriti odmah i povezati ga s odlomkom kad student započne rad.':'Dodaj tekst u rad kako bi se mogao povezati s PDF-om.'}</p>`}
          ${block?`<div class="d-quote src-excerpt" tabindex="0">${renderMarked(block.text,u.quote,u.quoteAt)}</div>
          ${flag?'<p class="d-note">Odlomak se promijenio. Ponovno odaberi tekst ili poveži cijeli odlomak.</p>':''}
          <div class="src-quote-tools">${button('src-selection','Poveži odabrani tekst','TextSelect','quiet','hidden')}${u.quote && u.quote!==block.text?button('src-full','Cijeli odlomak','Pilcrow','quiet'):''}</div>
          <p class="d-note">Za precizniju poveznicu označi dio teksta u odlomku.</p>`:''}
          ${file && !sample && ctx.sources.length?select('src-ref','Veza s literaturom',asOptions([['','Samostalan prilog'],...ctx.sources.map(s=>[s.id,crop([s.who,s.year,s.name].filter(Boolean).join(' · '),85)])]),source?.id||''):''}
          ${file && block?`<div class="src-save">
          ${button('src-save',u.mark?'Ažuriraj vezu':'Poveži s PDF-om','Link2','primary',flag||missing?'disabled':'')}
          ${u.mark?button('src-new','Nova veza','Plus','soft'):''}
          </div>`:''}
        </section>
        <section class="d-card d-stack">
          <div class="d-between"><h3>Spremljene veze</h3><span class="d-tag">${links.length}</span></div>
          ${links.length?`<div class="src-list">${links.map(m=>{
            const b=ctx.blocks.find(v=>v.id===m.block);
            const ref=ctx.sources.find(v=>v.id===m.source);
            return `<div class="src-entry ${u.mark===m.id?'is-src-active':''}">
              <button type="button" class="src-linkrow" data-do="src-link"${attr(m.id)}>
                <strong>${h(b?.heading||'Nedostaje odlomak')} · str. ${m.page}</strong>
                <span>${h(crop(m.quote,90))}</span>
                <small>${h(crop(ref?.name || getDoc(ctx,m.file)?.name || 'Nedostaje dokument',55))}</small>
              </button>${navig('src-delete','Unlink2','Ukloni poveznicu',attr(m.id))}
            </div>`;
          }).join('')}</div>`:'<div class="d-note">Odaberi stranicu i odlomak. Po želji označi točan dio stranice.</div>'}
        </section>
      </aside>
    </div>`;
  }
  function gotoPage(ctx,page){
    const u=ctx.args?.preview||ctx.ui.srcPdf, file=u.original||getDoc(ctx,u.file);
    if(!file)return;
    const n=bound(Math.round(Number(page))||u.page,1,file.pages);
    if(n===u.page){q(ctx,'#src-page').value=u.page;return;}
    if(ctx.args?.preview){
      const step=n>u.page?'src-next':'src-prev';
      u.page=n;
      ctx.go('pdf',ctx.args);
      (q(ctx,'[data-do="'+step+'"]:enabled')||q(ctx,'[data-do="src-back"]'))?.focus();
      return;
    }
    u.page=n;
    const saved=sourceData(ctx).marks.find(m=>m.id===u.mark && m.page===n);
    u.rect=saved?.rect?.slice()||null;
    u.drawing=false;
    ctx.refresh();
  }
  async function pdfAction(ctx,cmd,el){
    const u=ctx.args?.preview||ctx.ui.srcPdf, data=sourceData(ctx);
    const b=paragraphs(ctx).find(v=>v.id===u.block);
    switch(cmd){
      case 'src-preview':{
        const original=getDoc(ctx,u.file);
        if(!original||!tempFiles.has(u.file))return;
        ctx.go('pdf',{preview:{original,file:u.file,page:u.page,back:ctx.args}});
        q(ctx,'[data-do="src-back"]')?.focus();
        return;
      }
      case 'src-back':
        if(!ctx.args?.preview)return;
        ctx.go('pdf',u.back);
        q(ctx,'[data-do="src-preview"]')?.focus();
        return;
      case 'src-prev':return gotoPage(ctx,u.page-1);
      case 'src-next':return gotoPage(ctx,u.page+1);
      case 'src-jump':return ctx.jump(el.dataset.id);
      case 'src-draw':{
        const page=q(ctx,'.src-page');
        if(!page || page.hidden)return ctx.toast('Pričekaj da se stranica otvori.');
        u.drawing=!u.drawing;
        page.classList.toggle('src-drawing',u.drawing);
        el.setAttribute('aria-pressed',String(u.drawing));
        el.classList.toggle('primary',u.drawing);
        el.classList.toggle('soft',!u.drawing);
        el.innerHTML=icon('Highlighter',16)+(u.drawing?'Odustani':'Označi');
        q(ctx,'.src-status').textContent=u.drawing?'Povuci okvir oko podatka ili dodirni redak.':'Poveži stranicu s odlomkom u radu.';
        return;
      }
      case 'src-original':{
        const file=tempFiles.get(u.file)||(example(ctx)&&await sampleFile(u.file,'read').catch(()=>null));
        if(!file)return ctx.toast('Ponovno odaberi PDF s uređaja.');
        return D30.download(file,file.name);
      }
      case 'src-confirm':u.removing=true;break;
      case 'src-cancel':u.removing=false;break;
      case 'src-remove':{
        const id=u.file;
        if(id===DEMO || !u.removing)return;
        if(example(ctx)&&!getDoc(ctx,id)?.temporary){
          try{await sampleFile(id,'remove')}
          catch{return ctx.toast('PDF nije uklonjen. Pokušaj ponovno.')}
        }
        tempFiles.delete(id);
        data.files=data.files.filter(f=>f.id!==id);
        data.marks=data.marks.filter(m=>m.file!==id);
        if(u.file===id){u.removing=false;chooseMark(u,data.marks[0]);}
        return ctx.refresh(example(ctx)?'PDF je uklonjen iz prototipa.':'PDF je uklonjen iz Studija.');
      }
      case 'src-selection':
        if(!u.selection || !b?.text.includes(u.selection))return ctx.toast('Označi dio odlomka.');
        u.quote=u.selection;u.quoteAt=u.selectionAt;u.selection='';break;
      case 'src-full':u.quote='';u.quoteAt=undefined;break;
      case 'src-new':{
        const page=u.page;
        chooseMark(u,null);
        u.page=page;
        break;
      }
      case 'src-link':{
        const m=data.marks.find(x=>x.id===el.dataset.id);
        if(m){chooseMark(u,m);ctx.pick(m.block);u.removing=false;}
        break;
      }
      case 'src-delete':
        data.marks=data.marks.filter(m=>m.id!==el.dataset.id);
        if(u.mark===el.dataset.id)chooseMark(u,null);
        return ctx.refresh('Poveznica je uklonjena.');
      case 'src-save':{
        if(!b || !u.file || (u.quote && !b.text.includes(u.quote)))return;
        if(q(ctx,'.src-page')?.hidden)return ctx.toast('Stranica PDF-a još nije dostupna.');
        const mark={id:u.mark || ctx.uid(),block:u.block,file:u.file,page:u.page,rect:u.rect?.slice()||null,quote:u.quote||b.text,quoteAt:u.quote?u.quoteAt:0,source:u.source||''};
        const i=data.marks.findIndex(m=>m.id===mark.id);
        if(i<0)data.marks.unshift(mark);else data.marks[i]=mark;
        chooseMark(u,mark);ctx.pick(mark.block);
        return ctx.refresh('Povezano sa stranicom '+u.page+'.');
      }
      default:return;
    }
    ctx.refresh();
  }
  function bindPdfLinks(ctx,u){
    on(ctx,'src-block',id=>{u.block=id;u.quote='';u.quoteAt=undefined;u.mark='';ctx.pick(id);ctx.refresh();});
    on(ctx,'src-ref',id=>{u.source=id;});
  }
  function mountPdf(ctx){
    let alive=true, pdf=null,task=null;
    const u=ctx.args?.preview||ctx.ui.srcPdf, file=u.original||getDoc(ctx,u.file);
    function back(e){
      if(e.key==='Escape'){e.preventDefault();pdfAction(ctx,'src-back');}
    }
    if(ctx.args?.preview)ctx.root.addEventListener('keydown',back);
    on(ctx,'src-file',id=>{chooseMark(u,null);u.file=id;u.removing=false;ctx.refresh();});
    bindPdfLinks(ctx,u);
    on(ctx,'src-page',page=>gotoPage(ctx,page));
    q(ctx,'#src-page')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}});
    const upload=q(ctx,'#src-upload');
    if(upload&&(example(ctx)||ctx.privateReview)){
      const notice=ctx.privateReview?pdfNotice:'Odaberi samo ogledni PDF bez osobnih podataka. Datoteka će ostati u ovom pregledniku dok je ne ukloniš.';
      upload.title=notice;upload.setAttribute('aria-description',notice);
      upload.addEventListener('click',()=>ctx.toast(notice));
    }
    upload?.addEventListener('change',e=>addFile(ctx,e.target.files[0],()=>alive));
    const restore=q(ctx,'#src-restore'),confirmFile=q(ctx,'#src-same-file');
    if(confirmFile)confirmFile.onchange=()=>{restore.disabled=!confirmFile.checked};
    restore?.addEventListener('change',async e=>{
      if(confirmFile&&!confirmFile.checked)return;
      if(confirmFile)confirmFile.disabled=true;
      await addFile(ctx,e.target.files[0],()=>alive,file);
      if(confirmFile&&alive())confirmFile.disabled=false;
    });
    function captureSelection(){
      const excerpt=q(ctx,'.src-excerpt'), use=q(ctx,'[data-do="src-selection"]');
      const s=window.getSelection();
      if(!alive || !s || !s.rangeCount || !excerpt || !use || s.isCollapsed)return;
      if(!excerpt.contains(s.anchorNode) || !excerpt.contains(s.focusNode))return;
      const range=s.getRangeAt(0),start=range.cloneRange();
      start.selectNodeContents(excerpt);start.setEnd(range.startContainer,range.startOffset);
      const raw=s.toString();u.selection=raw.trim();u.selectionAt=start.toString().length+raw.length-raw.trimStart().length;use.hidden=!u.selection;
    }
    document.addEventListener('selectionchange',captureSelection);
    const page=q(ctx,'.src-page'), mark=q(ctx,'.src-highlight');
    if(page&&!u.original){
      let start=null;
      function point(e){
        const r=page.getBoundingClientRect();
        return [bound(100*(e.clientX-r.left)/r.width),bound(100*(e.clientY-r.top)/r.height)];
      }
      const show=rect=>{mark.hidden=!rect;mark.style.cssText=rectangleStyle(rect);};
      function rectangle(e){
        const [x,y]=point(e), w=Math.abs(x-start[0]), height=Math.abs(y-start[1]);
        if(w<1 && height<1)return [bound(x-28,0,44),bound(y-2.5,0,95),56,5];
        return [Math.min(x,start[0]),Math.min(y,start[1]),Math.min(100-Math.min(x,start[0]),Math.max(w,1)),Math.min(100-Math.min(y,start[1]),Math.max(height,1))];
      }
      page.addEventListener('pointerdown',e=>{
        if(!u.drawing || !e.isPrimary || e.button!==0)return;
        e.preventDefault();start=point(e);page.setPointerCapture(e.pointerId);
      });
      page.addEventListener('pointermove',e=>{if(start && e.isPrimary)show(rectangle(e));});
      page.addEventListener('pointercancel',()=>{start=null;show(u.rect);});
      page.addEventListener('pointerup',e=>{
        if(!start || !e.isPrimary)return;
        u.rect=rectangle(e);start=null;show(u.rect);
        q(ctx,'[data-do="src-draw"]').click();
        q(ctx,'.src-status').textContent='Označeno područje spremi uz odlomak.';
      });
    }
    if(file && file.id!==DEMO){
      const progress=q(ctx,'.src-progress');
      (async()=>{
        try{
          const source=tempFiles.get(file.id)||(example(ctx)&&!file.temporary&&await sampleFile(file.id,'read'));
          if(!alive)return;
          if(!source){progress.textContent='Lokalni PDF nije dostupan u ovom pregledniku. Dodaj datoteku s uređaja.';return;}
          pdf=await openPDF(source);
          if(!alive){await pdf.close();return;}
          const sheet=await pdf.page(u.page);
          if(!alive)return;
          const original=sheet.getViewport({scale:1});
          const viewport=sheet.getViewport({scale:Math.min(1540/original.width,2400/original.height)});
          const canvas=page.querySelector('canvas');
          canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height);
          task=sheet.render({canvas,viewport});
          await task.promise;
          if(alive){page.hidden=false;progress.hidden=true;}
        }catch(e){if(alive)progress.textContent='Prikaz stranice nije dostupan. Preuzmi izvornik ili dodaj drugi PDF.';}
      })();
    }
    return ()=>{
      alive=false;
      ctx.root.removeEventListener('keydown',back);
      document.removeEventListener('selectionchange',captureSelection);
      task?.cancel();pdf?.close().catch(()=>{});
    };
  }
  register('pdf',{render:renderPdf,action:pdfAction,mount:mountPdf,firstText(ctx,next){
    // Leave the active file picker, page render and annotation canvas mounted.
    const links=q(ctx,'.src-links');
    if(!links)return false;
    const u=ctx.ui.srcPdf;
    Object.assign(ctx,next);
    if(!u.block&&!u.mark)u.block=ctx.blocks[0].id;
    const refFocused=document.activeElement===q(ctx,'#src-ref');
    const template=document.createElement('template');
    template.innerHTML=renderPdf(ctx);
    links.replaceWith(template.content.querySelector('.src-links'));
    bindPdfLinks(ctx,u);
    if(refFocused)q(ctx,'#src-ref')?.focus({preventScroll:true});
    return false;
  }});

  // Two independent reading positions can also be synchronised by progress.
  function readState(ctx){
    const c=ctx.chapters;
    const u=ctx.ui.srcRead??={sync:false,left:c[0]?.id,right:c.find(ch=>/^zaključak$/i.test(ch.title))?.id||c[c.length-1]?.id,pos:{left:0,right:0},query:''};
    for(const side of ['left','right']){
      if(!c.some(ch=>ch.id===u[side]))u[side]=c[side==='left'?0:c.length-1]?.id;
    }
    return u;
  }
  function markText(s,query){
    if(!query)return h(s);
    const term=query.toLocaleLowerCase('hr');
    const lower=s.toLocaleLowerCase('hr');
    let index=0, result='';
    while(index<s.length){
      const hit=lower.indexOf(term,index);
      if(hit<0)break;
      result+=h(s.slice(index,hit))+'<mark>'+h(s.slice(hit,hit+term.length))+'</mark>';
      index=hit+term.length;
    }
    return result+h(s.slice(index));
  }
  function readPane(ctx,side){
    const u=readState(ctx), i=ctx.chapters.findIndex(ch=>ch.id===u[side]), chapter=ctx.chapters[i];
    if(!chapter)return '';
    const blocks=ctx.blocks.filter(b=>b.chapter===chapter.id);
    return `<section class="src-column">
      <div class="src-chapter">
        <select id="src-${side}" aria-label="${side==='left'?'Prvo':'Drugo'} poglavlje">${ctx.chapters.map((c,n)=>option(c.id,(n+1)+'. '+c.title,u[side])).join('')}</select>
        ${navig('src-back','ChevronLeft','Prethodno poglavlje',attr(side,'side')+(i===0?' disabled':''))}
        ${navig('src-forward','ChevronRight','Sljedeće poglavlje',attr(side,'side')+(i===ctx.chapters.length-1?' disabled':''))}
      </div>
      <div class="src-meter"><span style="width:${u.pos[side]*100}%"></span></div>
      <article id="src-pane-${side}" class="d-paper src-body" tabindex="0" aria-label="${h(chapter.title)}">
        <small>${h(String(i+1).padStart(2,'0'))} &nbsp; / &nbsp; ${h(String(ctx.chapters.length).padStart(2,'0'))}</small>
        <h2>${h(chapter.title)}</h2>
        ${blocks.length?blocks.map(b=>`<div class="src-line">
          <p>${markText(b.text||b.caption||({figure:'Slika',table:'Tablica',formula:'Jednadžba'}[b.kind]||''),u.query)}</p>
          <button type="button" class="src-jump" data-do="src-jump"${attr(b.id)} aria-label="Otvori u radu" title="Otvori u radu">${icon('ArrowUpRight',15)}</button>
        </div>`).join(''):'<p>Ovo poglavlje još nema teksta.</p>'}
      </article>
    </section>`;
  }
  // A work can already have headings or captions before its first paragraph.
  // Refresh only the tool so the teacher menu and the active search stay open.
  function firstText(ctx,next){
    const active=document.activeElement;
    const id=ctx.root.contains(active)&&active.id;
    const search=q(ctx,'#src-search')?.value;
    const range=id&&active.selectionStart!=null?[active.selectionStart,active.selectionEnd]:null;
    Object.assign(ctx,next);
    ctx.root.innerHTML=this.render(ctx);
    this.mount(ctx);
    if(search!==undefined)q(ctx,'#src-search').value=search;
    const field=id&&document.getElementById(id);
    if(field){
      field.focus({preventScroll:true});
      if(range)field.setSelectionRange(...range);
    }
    return false;
  }
  register('split',{
    firstText,
    render(ctx){
      if(!ctx.chapters.length)return `<p class="d-empty">${ctx.privateReview&&ctx.teacher&&!ctx.imported?'Usporedno čitanje bit će dostupno kad student započne prvo poglavlje.':'Dodaj poglavlje u rad za usporedno čitanje.'}</p>`;
      const u=readState(ctx);
      return `<div class="src-wrap d-stack">
        <div class="d-between src-toolbar">
          <div class="src-controls">
            ${button('src-sync',u.sync?'Povezano pomicanje':'Poveži pomicanje',u.sync?'Link2':'Unlink2',u.sync?'primary':'soft','aria-pressed="'+u.sync+'"')}
            ${button('src-swap','Zamijeni strane','GitCompareArrows','quiet')}
          </div>
          <div class="src-search"><input type="search" aria-label="Traži u oba poglavlja" placeholder="Traži u oba poglavlja" value="${h(u.query)}" id="src-search">
            ${navig('src-search','Search','Pronađi u tekstu')}</div>
        </div>
        <div class="src-results d-note" aria-live="polite" hidden></div>
        <div class="src-dual">${readPane(ctx,'left')}${readPane(ctx,'right')}</div>
      </div>`;
    },
    action(ctx,cmd,el){
      const u=readState(ctx),side=el.dataset.side;
      switch(cmd){
        case 'src-jump':return ctx.jump(el.dataset.id);
        case 'src-swap':
          [u.left,u.right]=[u.right,u.left];[u.pos.left,u.pos.right]=[u.pos.right,u.pos.left];
          break;
        case 'src-sync':
          u.sync=!u.sync;if(u.sync)u.pos.right=u.pos.left;
          break;
        case 'src-back':
        case 'src-forward':{
          const idx=ctx.chapters.findIndex(c=>c.id===u[side])+(cmd==='src-back'?-1:1);
          if(!ctx.chapters[idx])return;
          u[side]=ctx.chapters[idx].id;u.pos[side]=0;
          if(u.sync)u.pos.left=u.pos.right=0;
          break;
        }
        case 'src-search':{
          const term=step(ctx,'src-search').trim();
          u.index=term===u.query?(u.index||0)+1:0;
          u.query=term;u.searchNow=true;
          break;
        }
        default:return;
      }
      ctx.refresh();
    },
    mount(ctx){
      if(!ctx.chapters.length)return;
      const u=readState(ctx);
      const panes={left:q(ctx,'#src-pane-left'),right:q(ctx,'#src-pane-right')};
      const travel=p=>Math.max(0,p.scrollHeight-p.clientHeight);
      const meter=(p,n)=>{p.previousElementSibling.firstElementChild.style.width=(travel(p)?100*n:100)+'%';};
      const ignored={};
      const setPosition=(side,n)=>{
        const pane=panes[side];
        u.pos[side]=n;
        pane.scrollTop=n*travel(pane);
        ignored[side]=pane.scrollTop;
        meter(pane,n);
      };
      for(const side of ['left','right']){
        const pane=panes[side];
        on(ctx,'src-'+side,id=>{
          u[side]=id;u.pos[side]=0;
          if(u.sync)u.pos.left=u.pos.right=0;
          ctx.refresh();
        });
        setPosition(side,u.pos[side]);
        pane.addEventListener('scroll',()=>{
          if(Math.abs(pane.scrollTop-ignored[side])<0.7){ignored[side]=NaN;return;}
          if(!travel(pane))return;
          const n=bound(pane.scrollTop/travel(pane),0,1);
          u.pos[side]=n;
          meter(pane,n);
          if(u.sync)setPosition(side==='left'?'right':'left',n);
        },{passive:true});
      }
      const search=q(ctx,'#src-search');
      search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();q(ctx,'[data-do="src-search"]').click();}});
      search.addEventListener('search',()=>{if(!search.value && u.query){u.query='';ctx.refresh();}});
      if(u.query){
        const note=q(ctx,'.src-results'),counts=[];
        note.hidden=false;
        for(const [side,p] of Object.entries(panes)){
          const hits=p.querySelectorAll('mark');
          counts.push(hits.length);
          if(u.searchNow && hits.length){
            const target=hits[(u.index||0)%hits.length];
            target.classList.add('src-hit');
            const delta=target.getBoundingClientRect().top-p.getBoundingClientRect().top;
            const y=bound(p.scrollTop+delta-p.clientHeight*.3,0,travel(p));
            setPosition(side,y/(travel(p)||1));
          }
        }
        note.textContent='Pronađeno u prvom poglavlju '+counts[0]+', u drugom '+counts[1]+'.'+(counts.some(n=>n>1)?' Ponovi pretragu za sljedeći rezultat.':'');
      }
      u.searchNow=false;
    }
  });

  // Automatic entries follow manuscript block order. The sample annex is opt-in with real material.
  const kinds={figure:'Slika',table:'Tablica',graph:'Grafikon',formula:'Jednadžba',attachment:'Prilog'};
  const titles={figure:'Popis slika',table:'Popis tablica',graph:'Popis grafikona',formula:'Popis jednadžbi',attachment:'Popis priloga'};
  function collect(ctx){
    const cfg=ctx.data.srcIndex??={manual:[],labels:{},mode:'all'};
    const u=ctx.ui.srcIndex??={filter:'all'};
    const objects=ctx.imported?[]:ctx.indexItems||[];
    const index=new Map(objects.map(item=>[item.id,item]));
    const auto=[...ctx.blocks,...objects].filter(b=>Object.hasOwn(kinds,b.kind)).map(b=>({
      id:'auto-'+b.id,kind:b.kind,block:b.id,title:b.caption || (b.kind==='formula'?crop(b.text,98):'') || 'Bez opisa',auto:true
    }));
    const extras=ctx.demo && ctx.blocks.some(b=>b.id==='j' && /38/.test(b.text))?[
      {id:'demo-table',kind:'table',block:'j',title:'Aktivnosti izvan mreže po skupinama',sample:true},
      {id:'demo-graph',kind:'graph',block:'j',title:'Udio aktivnih sudionika u skupini',sample:true}
    ]:[];
    const sample=!!extras.length && (u.demo??=(!auto.length && !cfg.manual.length));
    const positions=new Map(ctx.blocks.map((b,i)=>[b.id,i]));
    const order=id=>index.has(id)?index.get(id).after-0.5:positions.get(id)??Infinity;
    const all=[...auto,...cfg.manual,...(sample?extras:[])].map(item=>({...item,...cfg.labels[item.id]}))
      .sort((a,b)=>order(a.block)-order(b.block));
    const counters=new Map();
    for(const entry of all){
      const b=index.get(entry.block)||ctx.blocks[positions.get(entry.block)],n=ctx.chapters.findIndex(c=>c.id===b?.chapter)+1;
      entry.object=index.has(entry.block);
      const prefix=cfg.mode==='chapter' && n?n+'.':'';
      const key=entry.kind+prefix;
      if(!b){entry.missing=true;entry.no='–';continue;}
      counters.set(key,(counters.get(key)||0)+1);
      entry.no=prefix+counters.get(key);entry.heading=b.heading;
    }
    const items=all.filter(i=>u.filter==='all'||i.kind===u.filter);
    const lines=Object.keys(kinds).map(kind=>{
      const group=items.filter(i=>i.kind===kind && !i.missing);
      return group.length?[titles[kind],...group.map(i=>kinds[kind]+' '+i.no+'. '+i.title+' — '+(i.sample?'Ogledni prilog ankete, str. 2':i.heading))].join('\n'):'';
    }).filter(Boolean).join('\n\n');
    return {cfg,u,all,items,lines,sample,extras};
  }
  function renderIndexes(ctx){
    const {cfg,u,all,items,lines,sample,extras}=collect(ctx);
    const editing=all.find(i=>i.id===u.edit);
    const block=ctx.blocks.find(b=>b.id===(editing?.block||ctx.selected)) || ctx.blocks[0];
    const anchorChoices=asOptions(ctx.blocks.map(b=>[b.id,b.heading+' · '+crop(b.caption||b.text||kinds[b.kind],50)]));
    const showForm=!!editing || u.adding || !all.length;
    return `<div class="src-wrap src-index-layout">
      <div class="d-stack">
        <div class="src-index-tools">
          ${select('src-filter','Prikaži',{all:'Sve vrste',...titles},u.filter)}
          ${select('src-number','Numeriranje',{all:'Kroz cijeli rad',chapter:'Po poglavljima'},cfg.mode)}
        </div>
        ${extras.length?`<label class="src-demo"><input type="checkbox" id="src-demo" ${sample?'checked':''}> Uključi dva primjera iz oglednog PDF-a</label>`:''}
        <section class="d-paper src-index-paper">
          <div class="src-paper-head"><span>${h(crop(ctx.title,72))}</span>${icon('ListOrdered',17)}</div>
          ${Object.keys(kinds).map(kind=>{
            const group=items.filter(i=>i.kind===kind);
            if(!group.length)return '';
            return `<h2>${titles[kind]}</h2>${group.map(i=>`
              <div class="src-item">
                <button type="button" data-do="${i.sample?'src-open-pdf':i.object?'src-index-jump':'src-jump'}" ${i.missing||i.object&&!D30.host.jumpIndex?'disabled':''} ${attr(i.block)} ${attr(i.id,'entry')} title="${i.sample?'Otvori prilog':'Otvori u radu'}">
                  <strong>${kinds[i.kind]} ${h(i.no)}.</strong>
                  <span>${h(i.title)}</span>
                  <small>${i.missing?'Odaberi novi odlomak':i.sample?'Ogledni prilog · PDF · str. 2':h(i.heading)} ${icon('ArrowUpRight',13)}</small>
                </button>
                <button type="button" class="src-edit" data-do="src-edit" ${attr(i.id)} aria-label="Uredi opis" title="Uredi opis">${icon('Pencil',15)}</button>
              </div>`).join('')}`;
          }).join('')}
          ${!items.length?'<p class="src-blank">Nema stavki za ovaj prikaz.</p>':''}
        </section>
        ${lines?`<div class="d-row">${button('src-copy','Kopiraj popis','Copy','soft')}${button('src-download','Preuzmi TXT','Download','quiet')}</div>`:''}
      </div>
      <aside class="d-stack">
        <section class="d-card d-stack">
          <div class="d-between"><h3>${editing?'Uredi stavku':'Stavke u radu'}</h3>${!showForm && ctx.blocks.length?button('src-add','Dodaj','Plus','primary'):''}</div>
          ${!showForm?'<p class="d-note">Slike, tablice i jednadžbe prepoznaju se u radu. Za grafikon ili dodatni prilog odaberi odlomak uz koji se pojavljuje.</p>':''}
          ${showForm && (ctx.blocks.length||editing?.auto)?`
            ${select('src-kind','Vrsta',kinds,editing?.kind||(u.filter!=='all'?u.filter:'figure'))}
            ${field('src-caption','Opis bez rednog broja',editing?.title||'','Upiši naziv stavke')}
            ${editing?.auto||editing?.sample?'':select('src-anchor','Mjesto u radu',anchorChoices,block?.id)}
            <div class="d-row">
              ${button('src-commit',editing?'Spremi opis':'Dodaj u popis','Check','primary')}
              ${all.length?button('src-stop','Odustani','','quiet'):''}
            </div>
            ${editing && !editing.auto && !editing.sample?button('src-unlist','Ukloni s popisa','Trash2','danger'):''}
            ${editing && cfg.labels[editing.id]?button('src-reset','Vrati izvorni opis','RotateCcw','quiet'):''}
          `:''}
          <div class="d-rule"></div>
          <p class="d-note">Redni brojevi prate raspored u radu. Izmjene opisa vrijede za ovaj popis. Tekst rada ostaje sačuvan.</p>
        </section>
        ${sample?button('src-open-pdf','Pogledaj ogledni prilog','FileSearch','soft',attr('j')):''}
      </aside>
    </div>`;
  }
  async function copyList(ctx,lines){
    try{
      await navigator.clipboard.writeText(lines);
      ctx.toast('Popis je kopiran.');
    }catch{
      const area=document.createElement('textarea');
      area.value=lines;area.setAttribute('readonly','');area.style.cssText='position:fixed;top:0;left:0;opacity:0';
      ctx.root.appendChild(area);area.select();
      let success=false;
      try{success=document.execCommand('copy');}catch{}
      area.remove();
      ctx.toast(success?'Popis je kopiran.':'Kopiranje nije dostupno. Preuzmi popis kao TXT.');
    }
  }
  register('indexes',{
    render:renderIndexes, firstText,
    action(ctx,cmd,el){
      const {cfg,u,all,lines}=collect(ctx);
      const e=all.find(v=>v.id===u.edit);
      if(['src-stop','src-reset','src-unlist'].includes(cmd))u.drafts?.delete(u.edit||'');
      switch(cmd){
        case 'src-open-pdf':{
          const m=sourceData(ctx).marks.find(i=>i.file===DEMO && i.block===el.dataset.id);
          ctx.ui.srcPdf={initialized:true,lastArg:el.dataset.id,page:2,file:DEMO,block:el.dataset.id};
          if(el.dataset.entry==='demo-graph')ctx.ui.srcPdf.rect=[6.5,59,87,15];
          else if(el.dataset.entry==='demo-table')ctx.ui.srcPdf.rect=[6.5,36.3,87,11];
          else if(m && m.page===2)chooseMark(ctx.ui.srcPdf,m);
          return ctx.go('pdf',{block:el.dataset.id});
        }
        case 'src-jump':return ctx.jump(el.dataset.id);
        case 'src-index-jump':return D30.host.jumpIndex?.(el.dataset.id);
        case 'src-add':u.adding=true;u.edit='';break;
        case 'src-edit':u.adding=false;u.edit=el.dataset.id;break;
        case 'src-stop':u.adding=false;u.edit='';break;
        case 'src-commit':{
          const title=step(ctx,'src-caption')?.trim(),kind=step(ctx,'src-kind');
          const block=step(ctx,'src-anchor')||e?.block;
          if(!title){q(ctx,'#src-caption')?.focus();return ctx.toast('Upiši opis stavke.');}
          if(!block || !kind)return;
          if(e && (e.auto||e.sample))cfg.labels[e.id]={title,kind};
          else if(e)Object.assign(cfg.manual.find(m=>m.id===e.id),{title,kind,block});
          else cfg.manual.push({id:ctx.uid(),title,kind,block});
          u.drafts?.delete(u.edit||'');u.edit='';u.adding=false;if(u.filter!=='all')u.filter=kind;
          return ctx.refresh('Popis je ažuriran.');
        }
        case 'src-reset':delete cfg.labels[u.edit];u.edit='';u.filter='all';break;
        case 'src-unlist':cfg.manual=cfg.manual.filter(i=>i.id!==u.edit);u.edit='';break;
        case 'src-copy':return copyList(ctx,lines);
        case 'src-download':return D30.download(new Blob(['\uFEFF',lines],{type:'text/plain;charset=utf-8'}),'Ductura-popisi.txt');
        default:return;
      }
      ctx.refresh();
    },
    mount(ctx){
      const {cfg,u}=collect(ctx);
      // A filter or numbering change redraws the entire form. Keep the
      // teacher's draft in transient UI state, outside the saved notebook.
      const review=ctx.privateReview&&ctx.teacher&&!ctx.imported;
      const fields=['src-caption','src-kind','src-anchor'];
      const idKey=u.edit||'',draft=u.drafts?.get(idKey);
      if(review)for(const id of fields){
        const field=q(ctx,'#'+id);
        if(!field)continue;
        if(draft?.[id]!==undefined)field.value=draft[id];
        field.addEventListener('input',()=>{
          (u.drafts??=new Map()).set(idKey,Object.fromEntries(fields.map(key=>[key,step(ctx,key)])));
        });
      }
      on(ctx,'src-number',v=>{cfg.mode=v;ctx.refresh();});
      on(ctx,'src-filter',v=>{
        u.filter=v;
        if(!u.drafts?.has(idKey)){u.edit='';u.adding=false;}
        if(review)ctx.redraw();else ctx.refresh();
      });
      on(ctx,'src-demo',()=>{u.demo=q(ctx,'#src-demo').checked;u.edit='';ctx.refresh();});
      if(u.edit||u.adding){const el=q(ctx,'#src-caption');if(el)requestAnimationFrame(()=>{if(el.isConnected){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'});}});}
    }
  });
})();
