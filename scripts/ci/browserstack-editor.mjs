// Device assertions use only rendered controls and the document, never editor commands.
const field = '.ProseMirror[contenteditable="true"]';
const keyboard = 'button[aria-label="Spusti tipkovnicu"]';
const marker = '72941386';
const citation = '[data-citation][data-source-id="726663aa-bf43-472c-8477-23e4e6d206a5"]';

// A paragraph's centre can land on the non-editable citation in Safari.
// Target the synthetic text itself, or use the visible writing control.
export async function resumeSafariWriting({ visible, click }, until, focused) {
  // Safari can expose neither control while dismissing the modal. Retry only
  // the lookup, never the gesture: a second tap could select or replace text.
  const target = await until(async () => {
    // The form can restore both focus and the software keyboard on its own.
    // The writing, geometry and native keyboard assertions still run afterwards.
    if (focused && await visible('type == "XCUIElementTypeKeyboard"')) return { kind: 'ready' };
    const text = await visible('type == "XCUIElementTypeStaticText" AND (label CONTAINS "' + marker + '" OR value CONTAINS "' + marker + '")');
    if (text) return { id: text, kind: 'text' };
    const write = await visible('type == "XCUIElementTypeButton" AND (label == "Piši" OR name == "Piši")');
    return write && { id: write, kind: 'write' };
  }, 5000);
  if (target.kind !== 'ready') await click(target.id);
  return target.kind;
}

// Map the visual viewport into the same client coordinates as the button.
// On iOS the document rect can already include the keyboard pan.
export function keyboardGeometry({ box, origin, view, hit, frameTop, innerHeight }) {
  const top = origin.top + view.pageTop;
  const left = origin.left + view.pageLeft;
  if (box.width < 44 || box.height < 44) return 'keyboard target size';
  if (!(box.left >= left - 1 && box.right <= left + view.width + 1
      && box.top >= top - 1 && box.bottom <= top + view.height + 1))
    return 'outside viewport ' + [box.top, box.bottom, top, view.height, view.scale].join('/')
      + ' frame/document/page/inner ' + [frameTop, origin.top, view.pageTop, innerHeight].join('/');
  return hit === true || 'keyboard hit test';
}

export async function checkEditor({ execute, until, tap, type, rotate, snapshot, stage, choose, keyboardVisible }) {
  const expect = (label, script, ...args) => {
    stage(label);
    return until(() => execute(script, ...args));
  };
  const writing = async (label, cited) => {
    stage(label);
    let last;
    await until(async () => {
      const state = await execute(`
        const [field, key, marker, citation, cited] = arguments;
        const editor = document.querySelector(field);
        const buttons = Array.from(document.querySelectorAll(key)).filter(b => b.getClientRects().length);
        if (!editor || document.activeElement !== editor) return 'focus';
        if (!editor.textContent.includes(marker)) return 'marker';
        if (cited && editor.querySelectorAll(citation).length !== 1) return 'citation count';
        if (buttons.length !== 1) return 'keyboard buttons ' + buttons.length;
        const button = buttons[0], box = button.getBoundingClientRect(), vv = visualViewport;
        const hit = document.elementFromPoint(box.x + box.width/2, box.y + box.height/2);
        const doc = document.documentElement.getBoundingClientRect();
        return {
          box: { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height },
          origin: { top: doc.top, left: doc.left },
          view: { pageTop: vv.pageTop, pageLeft: vv.pageLeft, height: vv.height, width: vv.width, scale: vv.scale },
          hit: button.contains(hit), frameTop: button.closest('[data-work-experience]')?.getBoundingClientRect().top, innerHeight
        };
      `, field, keyboard, marker, citation, cited);
      const result = state && typeof state === 'object' ? keyboardGeometry(state) : state;
      // Only fixed reasons and geometry, never document text.
      if (result !== true && result !== last) console.log(label, result);
      last = result;
      return result === true;
    });
  };

  await expect('render editor', 'return !!document.querySelector(arguments[0])', field + ' p');
  await tap(field + ' p');
  await type(field, marker);
  await keyboardVisible(true);
  await writing('typing in portrait', false);
  await snapshot('editor-portrait');
  const style = '[data-student-dock] select[aria-label="Stil odlomka"]';
  for (const [label, tag] of [['Poglavlje', 'h2'], ['Tekst', 'p']]) {
    await choose(style, label);
    await expect('verify style ' + tag, 'return document.querySelector(arguments[0])?.textContent.includes(arguments[1])',
      field + ' ' + tag, marker);
    if (!await execute('return document.activeElement === document.querySelector(arguments[0])', field)) await tap(field + ' ' + tag);
  }
  await tap('[data-student-dock] button[aria-label="Umetni navod"]');
  const sources = 'form section[aria-label="Izvori za navod"]';
  const option = sources + ' button';
  const submit = 'form button[type="submit"]';
  await expect('show source option', `
    const items = document.querySelectorAll(arguments[0]);
    return items.length === 1 && items[0].textContent.includes('Vrtlar (2022)') && !!items[0].getClientRects().length;
  `, option);
  const checkInput = (label, selector) => expect(label, `
    const input = document.querySelector(arguments[0])?.form?.querySelector('input:not([readonly])');
    return !!input?.getClientRects().length && parseFloat(getComputedStyle(input).fontSize) >= 16;
  `, selector);
  await checkInput('source search size', option);
  await tap(option, 'source');
  await expect('confirm source selection', `
    const button = document.querySelector(arguments[0]);
    return !!button?.getClientRects().length && !button.disabled &&
      button.form.querySelector('p')?.textContent.includes('Vrtlar (2022)');
  `, submit);
  await checkInput('citation page size', submit);
  await tap(submit, 'insert');
  await expect('insert citation', 'return document.querySelectorAll(arguments[0]).length === 1', field + ' ' + citation);
  await expect('close citation form', 'return !document.querySelector(arguments[0])', submit + ', ' + sources);
  await tap(field + ' p', 'resume');
  await writing('return to writing', true);
  await keyboardVisible(true, 'after citation');
  await rotate('LANDSCAPE');
  await keyboardVisible(true, 'after rotation');
  await writing('landscape keyboard', true);
  await snapshot('editor-landscape');
  await tap(keyboard);
  await expect('dismiss keyboard', 'return document.activeElement !== document.querySelector(arguments[0])', field);
  await keyboardVisible(false);
  await rotate('PORTRAIT');
  await expect('restore navigation', `
    const editor = document.querySelector(arguments[0]);
    return !!document.querySelector('[data-student-dock] [data-dock="write"]')?.getClientRects().length
      && editor?.textContent.includes(arguments[1]) && editor.querySelectorAll(arguments[2]).length === 1;
  `, field, marker, citation);
  await snapshot('editor-return');
}
