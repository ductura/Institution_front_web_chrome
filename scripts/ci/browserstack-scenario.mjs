// The anonymous sample has its own version player. Never submit the work.
export async function exercise({ wait, tap, type, dismissKeyboard, rotate, snapshot }) {
  const role = '[data-act="role"]';
  const student = '#writing[contenteditable="true"]';
  const mentor = '#writing[contenteditable="false"]';
  const frame = '#replayVersions h3';
  const check = async (label, selector, text = '') => {
    await wait(selector, text, label === 'student' ? 75000 : undefined);
    await snapshot(label);
  };
  await check('student', student, 'Uvod');
  await tap('#writing p');
  // A unique numeric marker is independent of predictive text and auto-capitalisation.
  const marker = '72941386';
  await type(student, marker);
  await wait(student, marker);
  await dismissKeyboard();
  await tap(role);
  await check('mentor', mentor, marker);
  await tap('button[data-act="history"][aria-label="Verzije rada"]');
  await tap('#modal [data-act="replay"]');
  await check('version-1', frame, 'V1');
  await tap('#modal [data-act="play"]');
  await wait(frame, 'V2');
  await wait('#modal [data-act="play"]', 'Ponovi');
  const version = await wait(frame);
  await rotate('LANDSCAPE');
  await check('landscape', frame, version);
  await rotate('PORTRAIT');
  await check('portrait', frame, version);
  await tap('#modal [data-act="close"]');
  await tap(role);
  await check('student-return', student, marker);
}
