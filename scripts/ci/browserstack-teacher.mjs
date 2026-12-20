// Device-only smoke. Touch the actual dialog, check the selected group and never tap Send.
export async function checkTeacher({ execute, until, tap, enter, rotate, snapshot }) {
  const button = '[data-testid="nova-objava"] button[aria-haspopup="dialog"]:enabled';
  const title = 'dialog[open] form input';
  const body = 'dialog[open] form textarea';
  const close = 'dialog[open] button[aria-label="Zatvori"]';
  const preview = '[data-testid="objava-pregled"]';
  const visible = selector => until(() => execute(`
    const element = document.querySelector(arguments[0]);
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const sheet = element.closest('dialog');
    return rect.width > 0 && rect.left >= -1 && rect.right <= innerWidth + 1
      && (!sheet || sheet.scrollWidth <= sheet.clientWidth + 1);
  `, selector));
  const draft = () => until(() => execute(`
    return document.querySelector(arguments[0])?.value === 'Seminar'
      && document.querySelector(arguments[1])?.value === 'Petak'
      && document.querySelector('[data-testid="objava-cilj"]')?.textContent.includes('Grupa A');
  `, title, body));
  await visible(button);
  await tap(button);
  await visible(title);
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
  await tap(close);
  await visible(button);
  await tap(button);
  await draft();
  await tap('dialog[open] form button[type="submit"]');
  await visible(preview);
  await until(() => execute(`
    const panel = document.querySelector(arguments[0]);
    return panel?.textContent.includes('Grupa A')
      && panel.querySelector('h4')?.textContent === 'Seminar'
      && panel.querySelector('[data-testid="objava-pregled-tekst"]')?.textContent === 'Petak';
  `, preview));
  await snapshot('teacher preview after reopen');
  await tap(close);
  await visible(button);
}
