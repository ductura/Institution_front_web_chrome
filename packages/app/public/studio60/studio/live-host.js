// The parent owns authentication, the current verified text and all server actions.
// Mount one sandbox per work and session. Only an opaque snapshot crosses into Studio.
(() => {
  'use strict';
  if (window.parent === window.self) return;
  const origin = new URL(document.baseURI).origin;
  if (origin === 'null') return;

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
    offline: 'Spremanje nije dostupno. Bilješke traju do izlaska iz pregleda.',
    conflict: 'Druga je kartica spremila promjenu. Kopiraj svoje bilješke prije ponovnog učitavanja.',
    retry: 'Promjene nisu spremljene.', limit: 'Promjene nisu spremljene. Skrati bilješke.',
    expired: 'Provjeri prijavu. Nove bilješke nisu spremljene.'
  };
  let saved = 'offline', hydrated = false;
  function status() {
    const label = document.querySelector('[data-sync]');
    if (!label) return;
    label.textContent = labels[saved] || labels.offline;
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

  let model, anchor, visible = false, exitPending = false;
  const targets = new Map();
  function snapshot(input) {
    const title = text(input.title).trim() || 'Rad';
    const version = revision(input.version);
    const chapters = [], blocks = [], seen = new Set();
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
      const block = Object.freeze({ id, chapter: chapter.id, heading: chapter.title, text: value, caption: '', kind: 'p' });
      chapter.blocks.push(block);
      blocks.push(block);
      targets.set(id, original);
    }
    for (const section of chapters) {
      Object.freeze(section.blocks);
      Object.freeze(section);
    }
    const selected = blocks.find(b => targets.get(b.id) === input.selected);
    const offset = Number.isSafeInteger(input.offset) && input.offset >= 0 && input.offset <= (selected?.text.length ?? 0)
      ? input.offset : 0;
    const quote = text(input.quote);
    anchor = { id: selected?.id || blocks[0]?.id || '', offset, quote: selected?.text.startsWith(quote, offset) ? quote : '' };
    const history = Array.isArray(input.history) ? input.history.flatMap(item => {
      const label = revision(item?.version);
      return label ? [Object.freeze({ version: label, title, when: text(item.when) })] : [];
    }) : [];
    return Object.freeze({
      host: 'mentor', key: 'review.' + (version || 'live'), teacher: true, canEdit: false, frozen: true, demo: false,
      title, version, history: Object.freeze(history), chapters: Object.freeze(chapters), blocks: Object.freeze(blocks),
      author: '', mentor: '', sources: Object.freeze([]), rules: Object.freeze([]), workTitles: Object.freeze([title]),
    });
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
  D30.host = Object.freeze({
    status, comment, retry: () => post('studio-retry'),
    save: state => post('studio-save', { state }),
    scope: () => model.key, read: () => model, prepare: () => ({ ...anchor }),
    teacher: () => true, editor: () => document.getElementById('paper'), contextBlock: () => null,
    jump: block => jump(block.id), goToWord: jump,
    focusSentence: (id, start, end) => exit('studio-jump', { id: targets.get(id), start, end }),
    nativeTools: () => exit('studio-tools'), example: () => post('studio-example'),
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
  channel.port1.onmessage = event => {
    const input = event.data;
    if (input?.type === 'studio-status') { saved = input.status; status(); return; }
    if (input?.type === 'studio-resume') { document.querySelector('[data-sys=example]')?.focus(); return; }
    if (input?.type === 'studio-busy') { D30.toast('Dovrši otvoreni komentar u radu prije prijenosa novog.'); return; }
    if (input?.type === 'studio-moved') { D30.toast('Provjeri označeni tekst u radu prije komentiranja.'); return; }
    if (input?.type === 'studio-hide') {
      visible = false;
      D30.close();
      return;
    }
    if (input?.type !== 'studio-init' ||
        !Array.isArray(input.blocks) || visible) return;
    model = snapshot(input);
    saved = input.status;
    if (!hydrated) {
      Object.assign(D30.memory(model.key), input.notes);
      hydrated = true;
    }
    document.documentElement.dataset.theme = input.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.paper = input.paper === 'dark' ? 'dark' : 'light';
    visible = true;
    D30.open();
  };
  window.parent.postMessage({ type: 'studio-ready' }, origin, [channel.port2]);
})();
