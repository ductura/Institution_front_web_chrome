// Check real taps, retry and remount on the physical phone. All data stays in the test document.
export async function checkNotifications({ execute, until, tap, rotate, snapshot }) {
  const ready = (revision, checked) => until(() => execute(`
    const inputs = document.querySelectorAll('section input[type=checkbox]');
    return document.querySelector('section')?.dataset.revision === arguments[0]
      && inputs.length === 6 && inputs[0].checked === arguments[1]
      && inputs[1].checked && inputs[2].checked
      && !inputs[3].checked && inputs[4].checked && inputs[5].checked;
  `, revision, checked));
  const result = role => until(() => execute(`
    return Boolean(document.querySelector('form [role="' + arguments[0] + '"]')?.textContent);
  `, role));
  await ready('0', true);
  await snapshot('notification settings portrait');
  await tap('form label');
  await ready('0', false);
  await tap('form button[type=submit]');
  await result('alert');
  await ready('0', false);
  await rotate('LANDSCAPE');
  await snapshot('notification settings landscape');
  await tap('form button[type=submit]');
  await result('status');
  await rotate('PORTRAIT');
  await tap('#reopen');
  await ready('1', false);
  await snapshot('notification settings reopened');
}
