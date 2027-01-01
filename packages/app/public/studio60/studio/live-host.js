// The parent owns authentication, the current verified text and all server actions.
// Mount one sandbox per work and session. Only an opaque snapshot crosses into Studio.
(() => {
  'use strict';
  if (window.parent === window.self) return;
  const { origin, searchParams } = new URL(document.baseURI);
  if (origin === 'null') return;

  // The rehearsal is a fresh, opaque iframe. It never opens the review
  // channel, receives private notes or installs server callbacks.
  if (searchParams.has('rehearsal')) {
    const copy = new MessageChannel();
    const port = copy.port1;
    port.onmessage = ({ data: { work, anchor, tool, theme, paper, student } }) => {
      port.onmessage = null;
      let teacher = student !== true;
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.paper = paper;
      document.title = 'Vježba na kopiji predaje';
      D30.host = Object.freeze({
        rehearsal: true, teacher: () => teacher, toggleRole: () => { teacher = !teacher; },
        scope: () => work.key, prepare: () => ({ ...anchor }),
        read: () => ({ ...work, teacher, frozen: true, canEdit: false, demo: false }),
        editor: () => document.getElementById('paper'), contextBlock: () => null,
        jump: () => {}, goToWord: () => false, replace: () => false, reorder: () => false,
        canWrite: () => false, typing: () => false, resume: () => false,
      });
      D30.boot();
      D30.installWriting?.();
      D30.onExit = () => parent.postMessage({ type: 'rehearsal-close' }, origin);
      D30.open(tool);
    };
    parent.postMessage({ type: 'rehearsal-ready' }, origin, [copy.port2]);
    return;
  }

  function practice(tool, selected) {
    if (!visible || !model.blocks.length) return;
    const { theme, paper } = document.documentElement.dataset;
    const start = selected && selected !== anchor.id ? { id: selected, offset: 0, quote: '' } : anchor;
    return { work: model, anchor: start, tool, theme, paper };
  }

  function rehearse(tool, selected) {
    const input = practice(tool, selected);
    if (input) post('studio-rehearse', input);
  }

  const channel = new MessageChannel();
  const post = (type, extra = {}) => channel.port1.postMessage({ type, ...extra });
  const readonly = () => false;
  const text = value => typeof value === 'string' ? value : '';
  const revision = n => Number.isSafeInteger(n) && n > 0 ? 'V' + n : '';
  // Studio renders IDs in HTML attributes, so never use external IDs in its templates.
  // Stable aliases preserve references across reopens, including reordered paragraphs.
  function alias(id) {
    return 'p' + Array.from(id, char => char.codePointAt(0).toString(16)).join('_');
  }
  const labels = {
    ready: 'Privatno spremanje je uključeno.', saving: 'Spremam…', saved: 'Spremljeno.',
    offline: 'Bilješke nisu učitane. Ponovno otvori Studio za novi pokušaj.',
    conflict: 'Spremljene bilješke razlikuju se od nacrta. Kopiraj svoje bilješke prije ponovnog učitavanja.',
    retry: 'Promjene nisu spremljene.', limit: 'Promjene nisu spremljene. Skrati bilješke.',
    expired: 'Provjeri prijavu. Nove bilješke nisu spremljene.'
  };
  let saved = 'offline', hydrated = false;
  let saveTicket = 0, pendingNotice = null;
  // Only confirm actions that describe private server saves. The sample also
  // has messages about local storage, changing roles and publication.
  const confirmations = new Set([
    'Pojam je spremljen.', 'Popis je ažuriran.', 'Kriterij je spremljen.', 'Odlomak je povezan.',
    'Nacrt je spremljen.', 'Privatna procjena je spremljena.', 'Vježba je dodana.',
    'Dodana je nova točka pripreme.', 'Uputa je spremljena.', 'Kartica je spremljena.',
    'Izvor je spremljen u matrici.', 'Veza je spremljena u karti.', 'Tablica je dodana analizi.',
    'Spremljene su vrijednosti i postupak za provjeru.', 'Odabir je spremljen.',
    'Prva procjena je spremljena. Rezultati su sada vidljivi.', 'Privatna bilješka je spremljena.',
    'Nacrt je spremljen u nastavničkom prikazu.', 'Odnos je spremljen.', 'Izvadak je spremljen za provjeru.',
    'Zapis je dodan u dnevnik.', 'Kartica je na vrhu stola.', 'Raspored je spremljen.',
    'Prijedlog redoslijeda spremljen je privatno.', 'Zbirka je spremljena u privatne bilješke.',
    'Pitanje je dostupno za vježbu.', 'Prijedlog za drugog mentora spremljen je privatno.',
    'Odgovor je spremljen i skriven drugoj strani.', 'Uputa je spremljena u privatnom primjeru.',
    'Prijedlozi su spremljeni privatno. Prije slanja potvrdi komentar.', 'Prijedlog dogovora je spremljen privatno.',
    'Slajd je spremljen.', 'Komentar je dodan uz odlomak.', 'Komentar je uklonjen.',
    'Mjesto i podsjetnik su spremljeni.', 'Zapis je dodan u privatnu putovnicu.',
  ]);
  function status() {
    const label = document.querySelector('[data-sync]');
    if (!label) return;
    label.textContent = labels[saved] || labels.offline;
    const warning = !['ready','saving','saved'].includes(saved);
    label.parentElement.hidden = !warning;
    // Where notes go is the same in every working state: the private notes on the server. Otherwise nothing is being saved.
    for (const home of document.querySelectorAll('[data-save-home]')) {
      home.textContent = ['ready', 'saving', 'saved'].includes(saved) ? 'Bilješke Studija spremaju se privatno na poslužitelju.' : labels[saved] || labels.offline;
    }
    const menuLabel = document.querySelector('[data-save-label]');
    if (menuLabel) menuLabel.textContent = warning ? '' : label.textContent;
    document.querySelector('[data-sys=retry]').hidden = saved !== 'retry';
  }
  function comment(id, body = '', span) {
    const block = model.blocks.find(b => b.id === id);
    if (!block) return D30.toast('Odlomak više nije dostupan.');
    if (body.length > 2000) return D30.toast('Za komentar skrati tekst na 2000 znakova.');
    if (span) {
      const selected = block.text.slice(span.from, span.to);
      const quote = selected.trim();
      if (!quote || [...quote].length > 500) return D30.toast('Označi do 500 znakova teksta.');
      const start = span.from + selected.length - selected.trimStart().length;
      return post('studio-comment', { id: targets.get(id), quote, body, start });
    }
    const quote = (anchor.id === id && anchor.quote) || [...block.text.trimStart()].slice(0,100).join('').trimEnd();
    post('studio-comment', { id: targets.get(id), quote, body });
  }

  // The only views the Studio window may ask the parent to open; the parent decides which of them this role has.
  const VIEWS = ['diff', 'remarks', 'review', 'preview', 'receipt'];
  let views = [];
  let model, anchor, visible = false, exitPending = false;
  const targets = new Map();
  const indexTargets = new Map();
  let defence = { rounds: [] };
  let discussion = { available: false, submitted: false, topics: [] };
  function acceptDefence(feed) {
    if (!Array.isArray(feed?.rounds)) return;
    const { topics = [], ...rest } = feed;
    const next = { available: !!feed.available, submitted: !!feed.submitted,
      topics: topics.map(topic => ({ ...topic, block: alias(topic.block) })) };
    if (JSON.stringify(next) !== JSON.stringify(discussion)) {
      discussion = next;
      if (visible) window.dispatchEvent(new Event('studio-discussion'));
    }
    defence = { ...rest, rounds: feed.rounds.map(round => ({
      ...round, claim: { ...round.claim, id: alias(round.claim.id) },
    })) };
  }
  function snapshot(input) {
    const title = text(input.title).trim() || 'Rad';
    const version = revision(input.version);
    const chapters = [], seen = new Set();
    let chapter;
    targets.clear();
    for (const item of input.blocks) {
      const original = text(item?.id), value = text(item?.text);
      if (!original || !value.trim() || seen.has(original)) continue;
      seen.add(original);
      const id = alias(original);
      const heading = [1, 2, 3].includes(item.level);
      if (heading || !chapter) {
        chapter = { id: 's' + id, depth: heading ? item.level - 1 : 0, title: heading ? value : title, blocks: [] };
        chapters.push(chapter);
        if (heading) continue;
      }
      chapter.blocks.push({ id, text: value });
      targets.set(id, original);
    }
    indexTargets.clear();
    const sections = new Map(chapters.map(section => [section.id, section]));
    const indexItems = Array.isArray(input.indexItems) ? input.indexItems.flatMap(item => {
      if (!text(item?.id) || !['figure','table','formula'].includes(item.kind)) return [];
      const id = 'index-' + alias(item.id);
      if (indexTargets.has(id)) return [];
      indexTargets.set(id, item.id);
      const section = item.section ? sections.get('s' + alias(text(item.section))) :
        (chapters[0]?.blocks[0]?.id && chapters[0].id === 's' + chapters[0].blocks[0].id ? chapters[0] : undefined);
      return [Object.freeze({ id, kind: item.kind, caption: text(item.caption), after: item.after,
        chapter: section?.id, heading: section?.title || title })];
    }) : [];
    const sources = Array.isArray(input.sources) ? input.sources.flatMap(item => {
      if (!text(item?.id) || !text(item.name)) return [];
      const cited = Array.isArray(item.blocks) ? item.blocks.map(id => alias(text(id))).filter(id => targets.has(id)) : [];
      return [Object.freeze({ id: 'ref' + alias(item.id), name: text(item.name), who: text(item.who),
        year: text(item.year), blocks: Object.freeze(cited) })];
    }) : [];
    const history = Array.isArray(input.history) ? input.history.flatMap(item => {
      const label = revision(item?.version);
      return label ? [Object.freeze({ version: label, title, when: text(item.when) })] : [];
    }) : [];
    const work = D30.mentorModel({
      key: 'review.' + (version || 'live'), title, version, history, chapters, indexItems, sources,
    });
    const { blocks } = work;
    const selected = blocks.find(b => targets.get(b.id) === input.selected);
    const offset = Number.isSafeInteger(input.offset) && input.offset >= 0 && input.offset <= (selected?.text.length ?? 0)
      ? input.offset : 0;
    const quote = text(input.quote);
    anchor = { id: selected?.id || blocks[0]?.id || '', offset, quote: selected?.text.startsWith(quote, offset) ? quote : '' };
    const author = text(input.author).trim();
    return author ? Object.freeze({ ...work, author }) : work;
  }

  function exit(type, extra) {
    if (!visible) return false;
    visible = false;
    exitPending = false;
    D30.close();
    post(type, extra);
    return true;
  }
  function jump(id) {
    const original = targets.get(id);
    return original !== undefined && exit('studio-jump', { id: original });
  }
  let summary = null, summaryTicket = 0, source = null, fromMenu = false, menuRow = false, pendingReturn = null;
  // A row of the Više window closes the window before the action runs; the generated header tells us which action came from it.
  window.addEventListener('studio-menu-row', () => { menuRow = true; setTimeout(() => { menuRow = false; }); });
  function stopReturn() {
    pendingReturn?.disconnect();
    pendingReturn = null;
  }
  function remember(trigger) {
    stopReturn();
    source = trigger;
    fromMenu = menuRow || !!trigger?.closest?.('dialog.su-vise');
    menuRow = false;
  }
  // The parent can ask before this frame is laid out again. Then focus once it is,
  // unless the user has moved focus meanwhile.
  function returnFocus(from) {
    stopReturn();
    const focus = () => {
      const previous = ['portfolio','preview','example','replay'].includes(from) ? source : null;
      const wasInMenu = ['portfolio','preview','example','replay'].includes(from) && fromMenu;
      source = null; fromMenu = false;
      if (previous?.isConnected && previous.getClientRects().length) return previous.focus();
      // The opener was a row of the Više window, which closed with the action: focus goes to the button that opens it.
      if (wasInMenu) return document.querySelector('[data-sys=teacher]')?.focus();
      const button = from === 'rehearsal' ? '[data-sys=teacher]' :
        from === 'replay' ? '#d-teacher:not([hidden]) [data-sys=replay], [data-do=wr-replay]' :
        from === 'preview' ? '[data-sys=preview]' :
        from === 'portfolio' ? '[data-do=cc-portfolio-open]' :
        from === 'mentors' ? '[data-do=cc-pair-open]' :
        from === 'audio' ? '[data-do=sharedVoice],[data-do=shareVoice]' :
        from === 'peer' ? '[data-do=as-peer-assignment]' :
        document.querySelector('#d-teacher:not([hidden])') ? '[data-sys=example]' : '[data-do=cm-example]';
      // The replay row lives in the closed Više window (core.js asks for it without a trigger), so the opener of that window gets the focus.
      (document.querySelector(button) || (from === 'replay' ? document.querySelector('[data-sys=teacher]') : null))?.focus();
    };
    const hidden = () => !innerWidth || !document.documentElement.getClientRects().length;
    if (!hidden() || typeof ResizeObserver !== 'function') return focus();
    const started = document.activeElement;
    pendingReturn = new ResizeObserver(() => {
      const moved = document.activeElement !== started && document.activeElement !== document.body;
      if (!moved && hidden()) return;
      stopReturn();
      if (moved) source = null;
      else focus();
    });
    pendingReturn.observe(document.documentElement);
  }
  function requestPortfolioSummary() {
    if (summary !== null) {
      summary = null;
      window.dispatchEvent(new Event('studio-portfolio-summary'));
    }
    const ticket = ++summaryTicket;
    if (visible && !document.hidden) post('studio-portfolio-summary', { ticket });
  }
  let micTicket = 0, onRecording = null;
  D30.host = Object.freeze({
    recordVoice: done => {
      onRecording = done;
      post('studio-microphone', { ticket: ++micTicket });
      return () => { if (onRecording === done) onRecording = null; };
    },
    replay: (id, trigger) => { remember(trigger); post('studio-replay', { nodeId: targets.get(id) }); },
    peerReview: () => post('studio-peer'),
    portfolioSummary: () => summary,
    requestPortfolioSummary,
    // Pointer activation need not focus the button. Return to the actual opener.
    portfolio: trigger => { remember(trigger); post('studio-portfolio'); },
    mentors: id => post('studio-mentors', { nodeId: targets.get(id) }),
    audio: (id, quote, note, audio) => {
      if(id===undefined)return post('studio-audio');
      const nodeId=targets.get(id);
      if(nodeId)return post('studio-audio', { initial: { nodeId, quote, note, audio } });
      D30.toast('Provjeri označeni odlomak prije dijeljenja.');
    },
    discussion: () => discussion,
    reply: (topic, body) => post('studio-defence-preview', {
      op: 'discussion', number: topic.number, count: topic.count, body,
    }),
    defence: () => defence,
    previewDefence: (number, count, op, question, review) =>
      post('studio-defence-preview', { number, count, op, question, review }),
    rehearse, status, comment, retry: () => post('studio-retry'),
    save: (state, message, current) => {
      // Preserve the local copy, including temporary media, across retries and conflicts.
      hydrated = true;
      pendingNotice = confirmations.has(message) ? { message, current } : null;
      // The host answers a message later. Until then an earlier »Spremljeno.« must not stand for this change.
      if (saved !== 'conflict' && saved !== 'expired') { saved = 'saving'; status(); }
      post('studio-save', { state, ticket: ++saveTicket });
    },
    scope: () => model.key, read: () => model, prepare: () => ({ ...anchor }),
    teacher: () => true, editor: () => document.getElementById('paper'), contextBlock: () => null,
    jumpIndex: id => indexTargets.has(id) && exit('studio-index-jump', { id: indexTargets.get(id) }),
    jump: block => jump(block.id), goToWord: jump,
    focusSentence: (id, start, end) => exit('studio-jump', { id: targets.get(id), start, end }),
    nativeTools: () => exit('studio-tools'),
    views: () => views,
    view: kind => views.includes(kind) && exit('studio-view', { view: kind }),
    example: (tool, trigger, selected) => {
      remember(trigger);
      const input = selected && tool !== 'peer' && practice(tool, selected);
      post('studio-example', { tool, practice: input ? { ...input, student: true } : null });
    },
    toggleRole: readonly, canWrite: readonly, typing: readonly, replace: readonly, reorder: readonly, resume: readonly,
  });

  D30.boot();
  D30.installWriting?.();
  const afterClose = D30.onExit;
  D30.onExit = () => {
    afterClose?.();
    if (!visible) return;
    // The Studio jump action closes the panel before calling host.jump in the same task.
    exitPending = true;
    queueMicrotask(() => { if (exitPending) exit('studio-close'); });
  };
  // The parent focuses this frame and posts the message in one step, but the frame runs in its own
  // process: the message can arrive first, and the browser ignores focus() in a frame without focus.
  let onFocus = null;
  function whenFocused(restore) {
    onFocus = restore;
    if (document.hasFocus()) settleFocus();
  }
  function settleFocus() {
    const restore = onFocus;
    onFocus = null;
    if (visible) restore?.();
  }
  window.addEventListener('focus', settleFocus);
  // Someone who clicks into the Studio first has already chosen where to continue.
  window.addEventListener('pointerdown', () => { onFocus = null; stopReturn(); }, true);

  channel.port1.onmessage = event => {
    const input = event.data;
    if (input?.type === 'studio-microphone-result') {
      if (input.ticket === micTicket && visible) {
        const done = onRecording;
        onRecording = null;
        done?.(input.clip);
      }
      return;
    }
    if (input?.type === 'studio-defence') {
      acceptDefence(input.feed);
      if (visible) window.dispatchEvent(new Event('studio-defence'));
      return;
    }
    if (input?.type === 'studio-defence-error') {
      D30.toast(input.invalid ? 'Provjeri poruku. Dopušteno je najviše 2000 znakova.' : 'Provjeri posljednji odgovor i pokušaj ponovno.');
      return;
    }
    if (input?.type === 'studio-first-text') {
      if (!visible || model.version || model.blocks.length || input.version !== undefined || !Array.isArray(input.blocks)) return;
      model = snapshot(input);
      if (model.blocks.length) D30.firstText();
      return;
    }
    if (input?.type === 'studio-theme') {
      document.documentElement.dataset.theme = input.theme === 'light' ? 'light' : 'dark';
      return;
    }
    if (input?.type === 'studio-status') {
      saved = input.status;
      status();
      if (input.ticket === saveTicket && saved !== 'saving') {
        const notice = pendingNotice;
        pendingNotice = null;
        if (visible && saved === 'saved' && notice?.current()) D30.toast(notice.message);
      }
      return;
    }
    if (input?.type === 'studio-portfolio-summary') {
      if (!visible || input.ticket !== summaryTicket) return;
      const count = input.count;
      const next = Number.isSafeInteger(count) && count >= 0 ? { available: true, count } : { available: false };
      if (next.available !== summary?.available || next.count !== summary?.count) {
        summary = next;
        window.dispatchEvent(new Event('studio-portfolio-summary'));
      }
      return;
    }
    if (input?.type === 'studio-resume') {
      if (input.from === 'portfolio') requestPortfolioSummary();
      whenFocused(() => returnFocus(input.from));
      return;
    }
    if (input?.type === 'studio-busy') { D30.toast('Dovrši otvoreni komentar u radu prije prijenosa novog.'); return; }
    if (input?.type === 'studio-passage-changed') {
      D30.toast('Odlomak se promijenio. Ponovno otvori Studio i provjeri tekst.');
      return;
    }
    if (input?.type === 'studio-moved') { D30.toast('Provjeri označeni tekst u radu prije komentiranja.'); return; }
    if (input?.type === 'studio-hide') {
      ++summaryTicket;
      stopReturn();
      pendingNotice = null;
      source = summary = onFocus = null;
      visible = false;
      D30.close();
      return;
    }
    if (input?.type !== 'studio-init' ||
        !Array.isArray(input.blocks) || visible) return;
    model = snapshot(input);
    views = Array.isArray(input.views) ? VIEWS.filter(view => input.views.includes(view)) : [];
    acceptDefence(input.defence);
    saved = input.status;
    if (!hydrated && saved !== 'offline') {
      Object.assign(D30.memory(model.key), input.notes);
      hydrated = true;
    }
    document.documentElement.dataset.theme = input.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.paper = input.paper === 'dark' ? 'dark' : 'light';
    stopReturn();
    summary = source = null;
    visible = true;
    const paragraph = text(input.replayParagraph);
    const block = paragraph && alias(paragraph);
    const focus = block && targets.has(block) && D30.entries.some(entry => entry.id === 'writing');
    const first = focus ? 'writing' : input.tool === 'live' && D30.entries.some(entry => entry.id === 'live') ? 'live' : 'home';
    D30.open(first, focus ? { block } : {});
    if (input.wheel) {
      const { id, word, start, x, y } = input.wheel;
      const item = model.blocks.find(b => targets.get(b.id) === id);
      if (!item || !text(word).trim() || !Number.isSafeInteger(start) || start < 0 ||
          !item.text.startsWith(word, start) || !Number.isFinite(x) || !Number.isFinite(y) ||
          !D30.reviewWheel(item.id, word, x, y, () => post('studio-wheel-end'))) D30.close();
      else if (!document.hasFocus()) whenFocused(() => document.querySelector('#wr-wheel:not([hidden]) #wr-buttons button')?.focus({ preventScroll: true }));
      return;
    }
    // Without this the focus stays on the frame's body, outside the panel, and Escape does nothing.
    if (!document.hasFocus()) whenFocused(() => {
      if (document.activeElement !== document.body) return;
      const heading = document.querySelector('#d30-title');
      (heading?.getClientRects().length ? heading : document.querySelector('.d30 .d-return'))?.focus({ preventScroll: true });
    });
    if (paragraph && !focus) D30.toast('Ovaj odlomak više nije dostupan.');
  };
  window.parent.postMessage({ type: 'studio-ready' }, origin, [channel.port2]);
})();
