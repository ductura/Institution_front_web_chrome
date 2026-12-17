// Separate, editable copy of the fictional submission. No account or real manuscript is used here.
(() => {
  'use strict';
  const edition = [1, 2, 3].find(n => String(n) === new URLSearchParams(location.search).get('edition')) || 3;
  const scope = 'sample.draft.v' + edition, key = 'ductura.' + scope;
  const editor = $('#writing'), dock = $('#dock'), status = $('#saved'), undo = $('#undo');
  const initial = () => chapters.map(ch => ({
    id: ch.id, title: ch.title, depth: 0,
    blocks: ch.blocks.filter(row => row[edition]).map(row => ({ id: row[0], kind: 'p', text: row[edition] }))
  }));
  const uid = () => 'draft-' + crypto.randomUUID();
  const validText = s => typeof s === 'string' && s.length <= 60000;
  function valid(list) {
    const ids = new Set();
    function unique(id) {
      if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,80}$/i.test(id) || ids.has(id)) return false;
      ids.add(id);
      return true;
    }
    return Array.isArray(list) && list.length > 0 && list.every(ch =>
      unique(ch?.id) && validText(ch.title) && [0,1,2].includes(ch.depth) && Array.isArray(ch.blocks) &&
      ch.blocks.every(b => unique(b?.id) && validText(b.text) && (b.kind === 'p' ||
        (b.kind === 'table' && validText(b.caption) && Array.isArray(b.rows) &&
          b.rows.every(r => Array.isArray(r) && r.length === 2 && r.every(validText))))));
  }

  let rows = initial(), previous = null, memoryOnly = false, conflict = false;
  try {
    previous = localStorage.getItem(key);
    const saved = JSON.parse(previous);
    if (valid(saved)) rows = saved;
  } catch { memoryOnly = true; }
  let mentor = false, composing = false, active = '', copy = null, lastInput = null;
  const history = [];
  const all = () => rows.flatMap(ch => ch.blocks);
  const writable = () => !mentor && !composing && !conflict;
  const paragraph = id => all().find(b => b.id === id && b.kind === 'p');
  const currentScope = () => copy?.id || scope;
  function showState() {
    undo.disabled = !writable() || !history.length;
    for (const id of ['add', 'table', 'reset']) $('#' + id).disabled = !writable();
    $('#edition').textContent = copy ? 'Kopija · privremeno' : 'Ogledni nacrt · V' + edition;
    status.textContent = conflict ? 'Druga kartica promijenila je nacrt. Ponovno učitaj stranicu.'
      : mentor ? 'Nastavnički prikaz · samo čitanje'
      : memoryOnly || copy ? 'Samo u ovoj kartici do zatvaranja' : 'Spremljeno u ovom pregledniku';
  }
  function persist() {
    if (!copy && !memoryOnly) {
      try {
        if (localStorage.getItem(key) !== previous) conflict = true;
        else {
          const raw = JSON.stringify(rows);
          localStorage.setItem(key, raw);
          previous = raw;
        }
      } catch { memoryOnly = true; }
    }
    showState();
  }
  window.addEventListener('storage', e => {
    if (!copy && (e.key === key || e.key === null) && e.newValue !== previous) {
      conflict = true;
      draw();
    }
  });
  function checkpoint(node = null) {
    if (node === null || lastInput !== node) {
      history.push(JSON.stringify(rows));
      if (history.length > 50) history.shift();
    }
    lastInput = node;
  }
  function edit(update) {
    if (!writable()) return false;
    checkpoint();
    update();
    persist();
    if (conflict) rows = JSON.parse(history.pop());
    draw();
    return !conflict;
  }
  function back() {
    if (!writable() || !history.length) return;
    rows = JSON.parse(history.pop());
    lastInput = null;
    persist();
    draw();
  }
  function editable(tag, value, set, label) {
    const node = document.createElement(tag);
    node.contentEditable = mentor || conflict ? 'false' : 'plaintext-only';
    node.textContent = value;
    node.setAttribute('aria-label', label);
    node.addEventListener('input', () => {
      if (mentor || conflict) return;
      checkpoint(node);
      const next = node.textContent.slice(0, 60000);
      if (next.length !== node.textContent.length) node.textContent = next;
      set(next);
      persist();
    });
    node.addEventListener('focus', () => { active = node.closest('[data-block]').id; });
    node.addEventListener('blur', () => { lastInput = null; });
    return node;
  }
  function table(b) {
    const grid = document.createElement('table');
    grid.append(editable('caption', b.caption, s => { b.caption = s; }, 'Opis tablice'));
    b.rows.forEach((row, i) => row.forEach((cell, j) => {
      const tr = grid.rows[i] || grid.insertRow();
      tr.insertCell().append(editable('div', cell, s => {
        row[j] = s;
        b.text = tableText(b);
      }, 'Redak ' + (i + 1) + ', stupac ' + (j + 1)));
    }));
    return grid;
  }
  function tableText(b) {
    return b.rows.map(r => r.join(' · ')).join('\n').slice(0, 60000);
  }
  function draw() {
    const page = document.createDocumentFragment();
    for (const ch of rows) {
      const heading = editable('h' + (2 + ch.depth), ch.title, s => { ch.title = s; }, 'Naslov poglavlja');
      heading.id = ch.id;
      heading.dataset.block = ch.id;
      page.append(heading);
      for (const b of ch.blocks) {
        const node = b.kind === 'table' ? table(b) : editable('p', b.text, s => { b.text = s; }, 'Odlomak · ' + ch.title);
        node.id = 'b' + b.id;
        node.dataset.block = b.id;
        for (const flag of ['bold', 'italic', 'highlight']) if (b[flag]) node.dataset[flag] = '';
        page.append(node);
      }
    }
    editor.replaceChildren(page);
    dock.replaceChildren();
    showState();
  }
  function contextBlock() {
    const current = document.getElementById(active);
    const node = editor.contains(current) && current?.dataset.block ? current : editor.querySelector('p');
    if (!node) return null;
    const target = node.matches('h2,h3,h4') ? node.nextElementSibling || node : node;
    return { node: target, active: node, id: target.dataset.block, container: editor };
  }
  function prepare() {
    const current = contextBlock(), selected = getSelection();
    const anchor = { id: current?.id || '', quote: '', offset: 0 };
    if (current && selected?.rangeCount) {
      const range = selected.getRangeAt(0);
      if (current.node.contains(range.commonAncestorContainer)) {
        const prefix = document.createRange();
        prefix.selectNodeContents(current.node);
        prefix.setEnd(range.startContainer, range.startOffset);
        anchor.offset = prefix.toString().length;
        anchor.quote = range.toString();
      }
    }
    return anchor;
  }
  function goToWord(id, offset = 0) {
    const node = document.getElementById('b' + id);
    if (!node || !editor.contains(node)) return false;
    const target = node.querySelector('caption') || node;
    if (writable()) {
      target.focus({ preventScroll: true });
      const leaf = target.firstChild;
      getSelection().collapse(leaf || target, leaf?.nodeType === 3 ? Math.min(offset, leaf.length) : 0);
    }
    node.scrollIntoView({ block: 'center' });
    return true;
  }
  function read() {
    const sections = rows.map(ch => ({ ...ch, blocks: ch.blocks.map(b => ({ ...b, chapter: ch.id, heading: ch.title })) }));
    return {
      host: 'student', key: currentScope(), teacher: mentor, canEdit: writable(), frozen: false, demo: !copy && edition === 3,
      title: copy?.title || title, author: copy ? '' : student, mentor: copy ? '' : teacher, version: copy ? 'Kopija' : 'V' + edition + ' · nacrt',
      history: copy ? [] : dates.slice(0, edition).map((when, n) => ({ title, version: 'V' + (n + 1), when })),
      chapters: sections, blocks: sections.flatMap(ch => ch.blocks), rules: [], workTitles: [copy?.title || title],
      sources: copy ? [] : rows.flatMap(ch => ch.id === 'literatura' ? ch.blocks.map(b => ({ id: 'ref-' + b.id, name: b.text, who: '', year: '' })) : []),
    };
  }
  function insertAfter(id, value, opts = {}) {
    const ch = rows.find(section => section.blocks.some(b => b.id === id)) || rows.find(section => section.id === id);
    if (!ch || !validText(value)) return false;
    const at = ch.blocks.findIndex(b => b.id === id);
    const b = { id: uid(), kind: opts.table ? 'table' : 'p', text: value };
    if (opts.table) {
      b.caption = 'Nova tablica';
      b.rows = [['Podatak', 'Vrijednost'], ['', '']];
      b.text = tableText(b);
    }
    const ok = edit(() => ch.blocks.splice(at < 0 ? 0 : at + (opts.before ? 0 : 1), 0, b));
    if (ok && !$('#app').inert) goToWord(b.id);
    return ok;
  }
  const plain = b => b && !b.bold && !b.italic && !b.highlight;
  D30.host = {
    edition, read, prepare, scope: currentScope, contextBlock, goToWord, jump: b => goToWord(b.id),
    teacher: () => mentor, canWrite: writable, editor: () => editor,
    typing: () => writable() && editor.contains(document.activeElement),
    resetDock: () => dock.replaceChildren(),
    toggleRole() { mentor = !mentor; lastInput = null; draw(); },
    replace(id, old, next) {
      const b = paragraph(id);
      if (!b || !old || !b.text.includes(old) || b.text.indexOf(old) !== b.text.lastIndexOf(old)) return false;
      const value = b.text.replace(old, () => next);
      return validText(value) && edit(() => { b.text = value; });
    },
    applyDraft(id, expected, next) {
      const b = paragraph(id);
      return !!plain(b) && b.text === expected && validText(next) && !!next.trim() && edit(() => { b.text = next; });
    },
    insertAfter,
    park(id, expected) {
      const b = paragraph(id);
      if (!plain(b) || b.text !== expected || !expected.trim() || all().filter(row => row.kind === 'p').length < 2) return false;
      if (!copy && edition === 3 && seed().comments.some(comment => comment.block === id)) return false;
      return edit(() => {
        const ch = rows.find(section => section.blocks.includes(b));
        ch.blocks.splice(ch.blocks.indexOf(b), 1);
      });
    },
    reorder(order) {
      const groups = new Map();
      let section;
      for (const ch of rows) {
        if (!section || !ch.depth) { section = []; groups.set(ch.id, section); }
        section.push(ch);
      }
      if (!Array.isArray(order) || order.length !== groups.size || new Set(order).size !== groups.size || order.some(id => !groups.has(id))) return false;
      return edit(() => { rows = order.flatMap(id => groups.get(id)); });
    },
    resume(packet) {
      if (!writable() || copy || memoryOnly) return false;
      const imported = packet.chapters.map(ch => ({ id: uid(), title: ch.title, depth: ch.depth,
        blocks: ch.blocks.map(b => ({ id: uid(), kind: 'p', text: b.text || b.caption })) }));
      if (!valid(imported)) return false;
      const target = imported.flatMap(ch => ch.blocks)[packet.blocks.findIndex(b => b.id === packet.selected)];
      D30.close();
      copy = { id: 'p.' + uid(), title: packet.title, original: rows };
      rows = imported;
      history.length = 0;
      $('#mast').textContent = packet.title;
      draw();
      if (target) goToWord(target.id, packet.offset);
      return true;
    },
  };
  function add(table = false) {
    const current = contextBlock();
    if (current) insertAfter(current.active.dataset.block, '', { table });
  }
  editor.addEventListener('compositionstart', () => { composing = true; });
  editor.addEventListener('compositionend', () => { composing = false; showState(); });
  editor.addEventListener('keydown', e => {
    if (!writable() || e.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); back(); }
    if (e.key === 'Enter' && !e.shiftKey && e.target.matches('p')) {
      e.preventDefault();
      const b = paragraph(e.target.dataset.block);
      const { offset, quote } = prepare();
      const ch = rows.find(section => section.blocks.includes(b));
      const next = { id: uid(), kind: 'p', text: b.text.slice(offset + quote.length) };
      if (edit(() => {
        b.text = b.text.slice(0, offset);
        ch.blocks.splice(ch.blocks.indexOf(b) + 1, 0, next);
      })) goToWord(next.id);
    }
  });
  undo.onclick = back;
  $('#add').onclick = () => add();
  $('#table').onclick = () => add(true);
  $('#reset').onclick = () => $('#restore').showModal();
  $('#cancel').onclick = () => $('#restore').close();
  $('#confirm').onclick = () => {
    $('#restore').close();
    if (copy) {
      rows = copy.original;
      copy = null;
      history.length = 0;
      $('#mast').innerHTML = paperHeading();
      draw();
    } else edit(() => { rows = initial(); });
  };

  // The shared adaptive keyboard supplies the context. Keep only commands this simple copy supports.
  const tools = { commands: 'home', comment: 'understanding', cite: 'citation', tables: 'indexes' };
  const labels = { bold: 'Podebljaj odlomak', italic: 'Nakoši odlomak', highlight: 'Istakni odlomak',
    insert: 'Dodaj odlomak', comment: 'Što smo razumjeli?', cite: 'Kontekst citata', tables: 'Popisi i numeriranje' };
  new MutationObserver(() => {
    for (const button of dock.querySelectorAll('[data-wrcmd]')) {
      const cmd = button.dataset.wrcmd;
      button.hidden = !(Object.hasOwn(tools, cmd) || Object.hasOwn(labels, cmd) || ['undo','keyboard','wheel','h2','h3','h4'].includes(cmd))
        || (button.dataset.kind === 'table' && cmd === 'bold');
      if (labels[cmd]) {
        button.setAttribute('aria-label', labels[cmd]);
        button.title = labels[cmd];
      }
    }
  }).observe(dock, { childList: true });
  dock.addEventListener('pointerdown', e => e.preventDefault());
  dock.addEventListener('click', e => {
    const cmd = e.target.closest('button')?.dataset.wrcmd;
    if (!cmd || !writable()) return;
    if (Object.hasOwn(tools, cmd)) return D30.open(tools[cmd]);
    if (cmd === 'undo') return back();
    if (cmd === 'insert') return add();
    if (cmd === 'keyboard') { document.activeElement?.blur(); dock.replaceChildren(); return; }
    const current = contextBlock();
    if (!current) return;
    if (['bold','italic','highlight'].includes(cmd)) {
      const b = paragraph(current.id);
      if (b && edit(() => { b[cmd] = !b[cmd]; })) goToWord(b.id);
    }
    if (['h2','h3','h4'].includes(cmd)) {
      const ch = rows.find(section => section.id === current.active.id);
      if (ch && edit(() => { ch.depth = Number(cmd[1]) - 2; })) document.getElementById(ch.id).focus();
    }
  });
  $('#mast').innerHTML = paperHeading();
  draw();
})();
