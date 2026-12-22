// Device-only smoke. Touch the actual dialog, check the selected group and never tap Send.
export async function checkTeacher({ execute, until, tapButton, enter, rotate, snapshot, mark }) {
  const button = '[data-testid="nova-objava"] button[aria-haspopup="dialog"]:enabled';
  const title = 'dialog[open] form input';
  const body = 'dialog[open] form textarea';
  const close = 'dialog[open] button[aria-label="Zatvori"]';
  const preview = '[data-testid="objava-pregled"]';
  // Keep the original bounds check. Report geometry only, never field values or page text.
  const visible = async selector => {
    let last;
    try {
      await until(async () => {
        last = await execute(`
          const el = document.querySelector(arguments[0]);
          const sheet = document.querySelector('dialog[open]');
          const bounds = node => {
            if (!node) return null;
            const r = node.getBoundingClientRect();
            return [r.left, r.right, r.width, node.clientWidth, node.scrollWidth];
          };
          const v = window.visualViewport;
          return {
            viewport: [innerWidth, innerHeight, v?.width, v?.offsetLeft, v?.scale],
            field: bounds(el), dialog: bounds(sheet),
            form: bounds(sheet?.querySelector('form')), header: bounds(sheet?.querySelector('header')),
            controls: Array.from(sheet?.querySelectorAll('input,textarea,button') ?? [], bounds)
          };
        `, selector);
        const { field, dialog, viewport } = last;
        return field && field[2] > 0 && field[0] >= -1 && field[1] <= viewport[0] + 1
          && (!dialog || dialog[4] <= dialog[3] + 1);
      });
    } finally {
      console.log('Teacher geometry', selector, JSON.stringify(last));
    }
  };
  const draft = () => until(() => execute(`
    return document.querySelector(arguments[0])?.value === 'Seminar'
      && document.querySelector(arguments[1])?.value === 'Petak'
      && document.querySelector('[data-testid="objava-cilj"]')?.textContent.includes('Grupa A');
  `, title, body));
  const open = async () => {
    mark('teacher opener ready');
    await visible(button);
    await execute(`
      const el = document.querySelector(arguments[0]);
      window.__teacherHit = false;
      el.addEventListener('click', () => { window.__teacherHit = true; }, { once: true });
    `, button);
    await tapButton(button, 'Nova objava');
    mark('teacher opener received click');
    await until(() => execute('return window.__teacherHit === true'));
    mark('teacher dialog opened');
    await until(() => execute('return !!document.querySelector("dialog[open]")'));
    mark('teacher title visible');
    await visible(title);
  };
  await open();
  await snapshot('teacher group announcement');
  await enter(title, 'Seminar');
  await enter(body, 'Petak');
  await draft();
  await rotate('LANDSCAPE');
  await draft();
  await visible(body);
  await snapshot('teacher draft landscape');
  await rotate('PORTRAIT');
  await visible(close);
  await tapButton(close, 'Zatvori');
  await open();
  await draft();
  await tapButton('dialog[open] form button[type="submit"]', 'Pregled');
  await visible(preview);
  await until(() => execute(`
    const panel = document.querySelector(arguments[0]);
    return panel?.textContent.includes('Grupa A')
      && panel.querySelector('h4')?.textContent === 'Seminar'
      && panel.querySelector('[data-testid="objava-pregled-tekst"]')?.textContent === 'Petak';
  `, preview));
  await snapshot('teacher preview after reopen');
  await tapButton(close, 'Zatvori');
  await visible(button);
}
